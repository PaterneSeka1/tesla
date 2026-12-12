import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type Assignment,
  type AssignmentBatchPreview,
  assignmentBatchInputSchema,
  assignmentBatchPreviewInputSchema,
  type AssignmentBatchResult,
  type AssignmentBlockCode,
  type AssignmentDetail,
  type AssignmentList,
  assignmentListQuerySchema,
  type AssignmentWorkInput,
  assignmentState,
  cancelAssignmentInputSchema,
  changeAssignmentDueInputSchema,
  compareAssignments,
  createAssignmentInputSchema,
  ELIGIBILITY_LABELS,
  formatDeadline,
  isBeforeDeadline,
  lessonKeyReadRef,
  lessonReadRef,
  type MyAssignments,
  type NotificationKind,
} from '@tesla/shared';
import { randomUUID } from 'node:crypto';
import { type Actor } from '../../common/actor.js';
import { assertCan } from '../../common/permissions.js';
import { isUniqueViolation } from '../../common/prisma-errors.js';
import { parseInput } from '../../common/validation.js';
import { type Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { assertCanAtWrite } from '../auth/write-authority.js';
import { loadEligibility } from '../evaluations/attempt-answers.js';
import { formatEvaluationCode } from '../evaluations/evaluation-common.js';
import {
  EvaluationSessionsService,
  HELD_LATE,
} from '../evaluations/evaluation-sessions.service.js';
import { assignmentOverdue } from './assignment-link.js';
import { recordAudit } from '../audit/audit-log.js';

const assignmentInclude = {
  scoutProfile: { select: { id: true, firstName: true, lastName: true, userId: true } },
  module: {
    select: {
      slug: true,
      publishedVersion: {
        select: { id: true, version: true, lessons: { select: { id: true, lessonKey: true } } },
      },
    },
  },
  version: { select: { id: true, version: true, title: true } },
  lesson: { select: { id: true, lessonKey: true, title: true, position: true } },
  lessons: {
    select: { lessonId: true, lessonKey: true, lessonTitle: true, position: true },
    orderBy: { position: 'asc' },
  },
  evaluation: { select: { id: true, number: true, moduleId: true } },
  evaluationVersion: { select: { version: true, title: true } },
  attempt: {
    select: { id: true, code: true, mode: true, status: true, offlineDecisionCode: true },
  },
  assignedBy: { select: { id: true, firstName: true, lastName: true } },
  events: {
    where: { kind: 'REMISE_HORS_DELAI' },
    select: { id: true },
    take: 1,
  },
} as const satisfies Prisma.LearningAssignmentInclude;

type AssignmentRow = Prisma.LearningAssignmentGetPayload<{ include: typeof assignmentInclude }>;

const assignmentNotFound = () =>
  new NotFoundException({ code: 'ASSIGNMENT_NOT_FOUND', message: 'Travail introuvable.' });

const assignmentChanged = () =>
  new ConflictException({
    code: 'ASSIGNMENT_CHANGED',
    message:
      'Ce travail a été modifié entre-temps (ou n’est plus ouvert). Rechargez-le avant de recommencer.',
  });

/** Lectures enregistrées (`userId|ref`) : seul indicateur de « leçon travaillée », jamais une maîtrise. */
type ReadSet = ReadonlySet<string>;

function toAssignment(row: AssignmentRow, now: Date, reads: ReadSet = new Set()): Assignment {
  const current = row.module.publishedVersion;
  const userId = row.scoutProfile.userId;
  const lessonRows =
    row.lessons.length > 0
      ? row.lessons
      : [
          {
            lessonId: row.lesson.id,
            lessonKey: row.lesson.lessonKey,
            lessonTitle: row.lesson.title,
            position: row.lesson.position,
          },
        ];
  const currentLesson = current?.lessons.find((lesson) => lesson.lessonKey === row.lessonKey);
  const dueAt = row.dueAt.toISOString();
  const attemptOpen = row.attempt?.status === 'EN_COURS' || row.attempt?.status === 'PREPAREE';
  return {
    id: row.id,
    status: row.status,
    state: assignmentState({ status: row.status, dueAt }, row.attempt?.status ?? null, now),
    revision: row.revision,
    scout: {
      id: row.scoutProfile.id,
      firstName: row.scoutProfile.firstName,
      lastName: row.scoutProfile.lastName,
      hasAccount: row.scoutProfile.userId !== null,
    },
    module: { slug: row.module.slug, title: row.version.title, version: row.version.version },
    lesson: {
      id: row.lesson.id,
      lessonKey: row.lesson.lessonKey,
      title: row.lesson.title,
      position: row.lesson.position,
      currentId: currentLesson?.id ?? null,
      newerVersion: !!current && current.id !== row.version.id,
    },
    lessons: lessonRows.map((lesson) => ({
      id: lesson.lessonId,
      lessonKey: lesson.lessonKey,
      title: lesson.lessonTitle,
      position: lesson.position,
      currentId: current?.lessons.find((item) => item.lessonKey === lesson.lessonKey)?.id ?? null,
      read: userId
        ? reads.has(`${userId}|${lessonKeyReadRef(row.module.slug, lesson.lessonKey)}`) ||
          reads.has(`${userId}|${lessonReadRef(row.module.slug, lesson.lessonTitle)}`)
        : null,
    })),
    evaluation: {
      id: row.evaluation.id,
      code: formatEvaluationCode(row.evaluation.number),
      title: row.evaluationVersion.title,
      version: row.evaluationVersion.version,
      scope: row.evaluation.moduleId === row.moduleId ? 'MODULE' : 'GENERAL',
    },
    dueAt,
    instructions: row.instructions,
    assignedBy: row.assignedBy,
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    submissionChannel: row.submissionChannel,
    onTime: row.submittedAt ? isBeforeDeadline(row.dueAt, row.submittedAt) : null,
    attempt: row.attempt
      ? {
          id: row.attempt.id,
          code: row.attempt.code,
          mode: row.attempt.mode,
          status: row.attempt.status,
        }
      : null,
    heldLate:
      row.status === 'ACTIVE' &&
      attemptOpen &&
      (row.events.length > 0 || row.attempt?.offlineDecisionCode === HELD_LATE),
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    cancelReason: row.cancelReason,
  };
}

/**
 * Travaux attribués (D224). Gestion par le responsable plein **en fonction** (revérifié dans la
 * transaction d'écriture) ; lecture personnelle par le routier destinataire. Une attribution ne
 * crée aucune tentative, ne consomme aucun essai, ne vaut ni dérogation ni acquis et ne modifie
 * jamais l'étape. Les règles d'éligibilité existantes sont vérifiées à la création et expliquées.
 */
@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: EvaluationSessionsService,
  ) {}

  /**
   * Attribution unitaire (méthode A historique) : même moteur que l'attribution groupée, une leçon,
   * un routier. Les blocages sont renvoyés en erreur, comme avant D227.
   */
  async create(actor: Actor, input: unknown): Promise<AssignmentDetail> {
    assertCan(actor, 'assignment.manage');
    const data = parseInput(createAssignmentInputSchema, input);
    const result = await this.createBatch(actor, {
      requestId: randomUUID(),
      moduleSlug: data.moduleSlug,
      scoutProfileIds: [data.scoutProfileId],
      works: [{ evaluationId: data.evaluationId, lessonIds: [data.lessonId], dueAt: data.dueAt }],
      ...(data.instructions && { instructions: data.instructions }),
    });
    const item = result.results[0]!;
    if (item.outcome === 'BLOQUE') throw blockException(item.code!, item.reason!);
    return this.detail(actor, item.assignmentId!);
  }

  /** Vérification avant confirmation : contenus publiés, puis chaque destinataire (sans écriture). */
  async previewBatch(actor: Actor, input: unknown): Promise<AssignmentBatchPreview> {
    assertCan(actor, 'assignment.manage');
    const data = parseInput(assignmentBatchPreviewInputSchema, input);
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const target = await resolveTarget(tx, data.moduleSlug, data.works, now);
      const recipients: AssignmentBatchPreview['recipients'] = [];
      for (const scoutId of data.scoutProfileIds) {
        const profile = await tx.scoutProfile.findUnique({ where: { id: scoutId } });
        const items: AssignmentBatchPreview['recipients'][number]['items'] = [];
        for (const work of target.works) {
          const block = await checkRecipient(tx, profile, work, now);
          items.push({
            evaluationId: work.evaluation.id,
            eligible: !block,
            code: block?.code ?? null,
            reason: block?.reason ?? null,
          });
        }
        recipients.push({ scout: recipientOf(profile, scoutId), items });
      }
      return { module: target.summary, works: target.works.map(workSummary), recipients };
    });
  }

  /**
   * Attribution groupée (D227), moteur unique des trois méthodes (fiche routier, leçon, module) :
   * un travail individuel par routier et par questionnaire, chacun dans **sa propre transaction**.
   * Le résultat détaille chaque création, chaque blocage (motif) et chaque reprise : rejouer la même
   * demande (`requestId`) ne crée aucun doublon et ne modifie aucun travail existant.
   */
  async createBatch(actor: Actor, input: unknown): Promise<AssignmentBatchResult> {
    assertCan(actor, 'assignment.manage');
    const data = parseInput(assignmentBatchInputSchema, input);
    const now = new Date();
    const target = await this.prisma.$transaction(async (tx) => {
      await assertCanAtWrite(tx, actor, 'assignment.manage');
      return resolveTarget(tx, data.moduleSlug, data.works, now);
    });
    const results: AssignmentBatchResult['results'] = [];
    for (const scoutId of data.scoutProfileIds) {
      for (const work of target.works) {
        results.push(
          await this.createWork(actor, {
            scoutId,
            target,
            work,
            requestId: data.requestId,
            instructions: data.instructions || null,
          }),
        );
      }
    }
    return { requestId: data.requestId, results };
  }

  private async createWork(
    actor: Actor,
    input: {
      scoutId: string;
      target: ResolvedTarget;
      work: ResolvedWork;
      requestId: string;
      instructions: string | null;
    },
  ): Promise<AssignmentBatchResult['results'][number]> {
    const { scoutId, target, work, requestId } = input;
    const evaluationId = work.evaluation.id;
    const replayed = async () => {
      const existing = await this.prisma.learningAssignment.findUnique({
        where: {
          requestId_scoutProfileId_evaluationId: {
            requestId,
            scoutProfileId: scoutId,
            evaluationId,
          },
        },
        select: { id: true, scoutProfile: true },
      });
      return existing
        ? {
            scout: recipientOf(existing.scoutProfile, scoutId),
            evaluationId,
            outcome: 'DEJA_CREE' as const,
            assignmentId: existing.id,
            code: null,
            reason: null,
          }
        : null;
    };
    try {
      return await this.prisma.$transaction(async (tx) => {
        await assertCanAtWrite(tx, actor, 'assignment.manage');
        // Sérialise les attributions concurrentes pour ce routier (double clic, deux onglets).
        await tx.$queryRaw`SELECT id FROM scout_profiles WHERE id = ${scoutId}::uuid FOR UPDATE`;
        const profile = await tx.scoutProfile.findUnique({ where: { id: scoutId } });
        const already = await tx.learningAssignment.findUnique({
          where: {
            requestId_scoutProfileId_evaluationId: {
              requestId,
              scoutProfileId: scoutId,
              evaluationId,
            },
          },
          select: { id: true },
        });
        if (already) {
          return {
            scout: recipientOf(profile, scoutId),
            evaluationId,
            outcome: 'DEJA_CREE' as const,
            assignmentId: already.id,
            code: null,
            reason: null,
          };
        }
        await assertTargetUnchanged(tx, target, work);
        const now = new Date();
        const block = await checkRecipient(tx, profile, work, now);
        if (block || !profile) {
          return {
            scout: recipientOf(profile, scoutId),
            evaluationId,
            outcome: 'BLOQUE' as const,
            assignmentId: null,
            code: block?.code ?? 'SCOUT_PROFILE_NOT_FOUND',
            reason: block?.reason ?? 'Routier introuvable.',
          };
        }
        const [first] = work.lessons;
        const created = await tx.learningAssignment.create({
          data: {
            scoutProfileId: profile.id,
            moduleId: target.moduleId,
            moduleVersionId: target.versionId,
            lessonId: first!.id,
            lessonKey: first!.lessonKey,
            lessonTitle: first!.title,
            evaluationId,
            evaluationVersionId: work.evaluation.versionId,
            dueAt: work.dueAt,
            instructions: input.instructions,
            assignedById: actor.userId,
            requestId,
            lessons: {
              create: work.lessons.map((lesson) => ({
                lessonId: lesson.id,
                lessonKey: lesson.lessonKey,
                lessonTitle: lesson.title,
                position: lesson.position,
              })),
            },
          },
        });
        await tx.learningAssignmentEvent.create({
          data: {
            assignmentId: created.id,
            kind: 'CREEE',
            actorId: actor.userId,
            toDueAt: work.dueAt,
          },
        });
        await recordAudit(tx, {
          actorId: actor.userId,
          action: 'assignment.created',
          entityType: 'LearningAssignment',
          entityId: created.id,
          metadata: {
            scoutProfileId: profile.id,
            evaluationId,
            lessonCount: work.lessons.length,
            requestId,
          },
        });
        await notify(tx, profile.userId, {
          kind: 'TRAVAIL_ATTRIBUE',
          title: 'Nouveau travail à réaliser',
          body: `${lessonsPhrase(work.lessons.map((lesson) => lesson.title))} et leur évaluation. ${formatDeadline(work.dueAt.toISOString())}.`,
          dedupeKey: `assignment:${created.id}:created`,
        });
        return {
          scout: recipientOf(profile, scoutId),
          evaluationId,
          outcome: 'CREE' as const,
          assignmentId: created.id,
          code: null,
          reason: null,
        };
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Course perdue : même demande rejouée en parallèle, ou travail ouvert créé entre-temps.
      const again = await replayed();
      if (again) return again;
      const profile = await this.prisma.scoutProfile.findUnique({ where: { id: scoutId } });
      return {
        scout: recipientOf(profile, scoutId),
        evaluationId,
        outcome: 'BLOQUE',
        assignmentId: null,
        code: 'ASSIGNMENT_ALREADY_OPEN',
        reason: 'Un travail est déjà ouvert pour ce routier sur ce questionnaire.',
      };
    }
  }

  /** Nouvelle échéance (prolongation ou correction), historisée ; jamais dans le passé. */
  async changeDue(actor: Actor, id: string, input: unknown): Promise<AssignmentDetail> {
    assertCan(actor, 'assignment.manage');
    const {
      dueAt: raw,
      expectedRevision,
      reason,
    } = parseInput(changeAssignmentDueInputSchema, input);
    const dueAt = new Date(raw);
    const now = new Date();
    if (dueAt <= now) {
      throw new UnprocessableEntityException({
        code: 'INVALID_DUE_AT',
        message: 'La nouvelle date limite doit être postérieure à maintenant.',
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await assertCanAtWrite(tx, actor, 'assignment.manage');
      const current = await tx.learningAssignment.findUnique({
        where: { id },
        select: {
          dueAt: true,
          attemptId: true,
          scoutProfile: { select: { userId: true } },
          lessonTitle: true,
        },
      });
      if (!current) throw assignmentNotFound();
      const updated = await tx.learningAssignment.updateMany({
        where: { id, revision: expectedRevision, closedAt: null },
        data: { dueAt, revision: { increment: 1 } },
      });
      if (updated.count === 0) throw assignmentChanged();
      await tx.learningAssignmentEvent.create({
        data: {
          assignmentId: id,
          kind: 'ECHEANCE_MODIFIEE',
          actorId: actor.userId,
          fromDueAt: current.dueAt,
          toDueAt: dueAt,
          reason: reason || null,
        },
      });
      // Copie hors ligne en cours : son autorisation suit la nouvelle échéance, sans jamais
      // dépasser le délai habituel de 24 h depuis sa réservation.
      if (current.attemptId) {
        const attempt = await tx.evaluationAttempt.findUnique({
          where: { id: current.attemptId },
          select: { mode: true, status: true, offlineIssuedAt: true, offlineExpiresAt: true },
        });
        if (
          attempt?.mode === 'HORS_LIGNE' &&
          attempt.status === 'EN_COURS' &&
          attempt.offlineIssuedAt
        ) {
          const usual = new Date(attempt.offlineIssuedAt.getTime() + 24 * 60 * 60 * 1000);
          const next = dueAt < usual ? dueAt : usual;
          if (!attempt.offlineExpiresAt || next > attempt.offlineExpiresAt) {
            await tx.evaluationAttempt.update({
              where: { id: current.attemptId },
              data: { offlineExpiresAt: next },
            });
          }
        }
      }
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'assignment.due_changed',
        entityType: 'LearningAssignment',
        entityId: id,
        metadata: { from: current.dueAt.toISOString(), to: dueAt.toISOString() },
      });
      await notify(tx, current.scoutProfile.userId, {
        kind: 'TRAVAIL_ECHEANCE_MODIFIEE',
        title: 'Échéance modifiée',
        body: `Leçon « ${current.lessonTitle} ». ${formatDeadline(dueAt.toISOString())}.`,
        dedupeKey: `assignment:${id}:due:${expectedRevision + 1}`,
      });
    });
    return this.detail(actor, id);
  }

  /** Annulation motivée : la tentative éventuelle reste une copie ordinaire, rien n'est effacé. */
  async cancel(actor: Actor, id: string, input: unknown): Promise<AssignmentDetail> {
    assertCan(actor, 'assignment.manage');
    const { expectedRevision, reason } = parseInput(cancelAssignmentInputSchema, input);
    await this.prisma.$transaction(async (tx) => {
      await assertCanAtWrite(tx, actor, 'assignment.manage');
      const current = await tx.learningAssignment.findUnique({
        where: { id },
        select: { lessonTitle: true, scoutProfile: { select: { userId: true } } },
      });
      if (!current) throw assignmentNotFound();
      const now = new Date();
      const updated = await tx.learningAssignment.updateMany({
        where: { id, revision: expectedRevision, closedAt: null },
        data: {
          status: 'ANNULEE',
          closedAt: now,
          cancelledAt: now,
          cancelledById: actor.userId,
          cancelReason: reason,
          revision: { increment: 1 },
        },
      });
      if (updated.count === 0) throw assignmentChanged();
      await tx.learningAssignmentEvent.create({
        data: { assignmentId: id, kind: 'ANNULEE', actorId: actor.userId, reason },
      });
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'assignment.cancelled',
        entityType: 'LearningAssignment',
        entityId: id,
      });
      await notify(tx, current.scoutProfile.userId, {
        kind: 'TRAVAIL_ANNULE',
        title: 'Travail annulé',
        body: `Le travail sur la leçon « ${current.lessonTitle} » a été annulé. La leçon reste consultable.`,
        dedupeKey: `assignment:${id}:cancelled`,
      });
    });
    return this.detail(actor, id);
  }

  /** Suivi du plein : travaux ouverts (ou tous), échéances les plus proches d'abord. */
  async list(actor: Actor, query: unknown): Promise<AssignmentList> {
    assertCan(actor, 'assignment.manage');
    const { scoutProfileId, moduleSlug, lessonKey, status } = parseInput(
      assignmentListQuerySchema,
      query,
    );
    // Même requête pour la fiche routier et le suivi depuis « Cours » (D227).
    const rows = await this.prisma.learningAssignment.findMany({
      where: {
        ...(scoutProfileId && { scoutProfileId }),
        ...(moduleSlug && { module: { slug: moduleSlug } }),
        ...(lessonKey && { lessons: { some: { lessonKey } } }),
        ...(status === 'open' && { closedAt: null }),
      },
      include: assignmentInclude,
      orderBy: { dueAt: 'asc' },
      take: 500,
    });
    const now = new Date();
    const reads = await this.readsOf(rows);
    return {
      items: rows.map((row) => toAssignment(row, now, reads)).sort(compareAssignments),
    };
  }

  async detail(actor: Actor, id: string): Promise<AssignmentDetail> {
    assertCan(actor, 'assignment.manage');
    const row = await this.prisma.learningAssignment.findUnique({
      where: { id },
      include: assignmentInclude,
    });
    if (!row) throw assignmentNotFound();
    const events = await this.prisma.learningAssignmentEvent.findMany({
      where: { assignmentId: id },
      include: { actor: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return {
      ...toAssignment(row, new Date(), await this.readsOf([row])),
      events: events.map((event) => ({
        id: event.id,
        kind: event.kind,
        actor: event.actor,
        fromDueAt: event.fromDueAt?.toISOString() ?? null,
        toDueAt: event.toDueAt?.toISOString() ?? null,
        reason: event.reason,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  /** Travaux du routier connecté, échéances les plus proches d'abord (historique compris). */
  async mine(actor: Actor): Promise<MyAssignments> {
    assertCan(actor, 'assignment.own');
    const profile = await this.prisma.scoutProfile.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!profile) return { linked: false, items: [] };
    const rows = await this.prisma.learningAssignment.findMany({
      where: { scoutProfileId: profile.id },
      include: assignmentInclude,
      orderBy: { dueAt: 'asc' },
      take: 100,
    });
    const now = new Date();
    const reads = await this.readsOf(rows);
    return {
      linked: true,
      items: rows.map((row) => toAssignment(row, now, reads)).sort(compareAssignments),
    };
  }

  /** Lectures enregistrées des leçons de ces travaux (une requête, comptes rattachés seulement). */
  private async readsOf(rows: readonly AssignmentRow[]): Promise<ReadSet> {
    const users = new Set<string>();
    const refs = new Set<string>();
    for (const row of rows) {
      if (!row.scoutProfile.userId) continue;
      users.add(row.scoutProfile.userId);
      for (const lesson of row.lessons.length > 0 ? row.lessons : []) {
        refs.add(lessonKeyReadRef(row.module.slug, lesson.lessonKey));
        refs.add(lessonReadRef(row.module.slug, lesson.lessonTitle));
      }
      refs.add(lessonKeyReadRef(row.module.slug, row.lesson.lessonKey));
      refs.add(lessonReadRef(row.module.slug, row.lesson.title));
    }
    if (users.size === 0) return new Set();
    const events = await this.prisma.learningEvent.findMany({
      where: { kind: 'LECON_LUE', userId: { in: [...users] }, ref: { in: [...refs] } },
      select: { userId: true, ref: true },
    });
    return new Set(events.map((event) => `${event.userId}|${event.ref}`));
  }

  /**
   * Remise d'une copie conservée sur le serveur (D224) : copie en ligne ou hors ligne reçue après
   * l'échéance, remise après une prolongation. Mêmes contrôles que la remise ordinaire.
   */
  async submitHeld(actor: Actor, id: string): Promise<MyAssignments> {
    assertCan(actor, 'assignment.own');
    const row = await this.prisma.learningAssignment.findFirst({
      where: { id, scoutProfile: { userId: actor.userId } },
      select: { status: true, dueAt: true, attemptId: true },
    });
    if (!row) throw assignmentNotFound();
    if (row.status !== 'ACTIVE' || !row.attemptId) throw assignmentChanged();
    if (!isBeforeDeadline(row.dueAt, new Date())) throw assignmentOverdue(row.dueAt);
    await this.sessions.submit(actor, row.attemptId, undefined, { heldOffline: true });
    return this.mine(actor);
  }
}

/** Notification au titulaire du compte rattaché (aucune pour un routier sans compte). */
async function notify(
  tx: Prisma.TransactionClient,
  userId: string | null,
  draft: { kind: NotificationKind; title: string; body: string; dedupeKey: string },
): Promise<void> {
  if (!userId) return;
  await tx.notification.createMany({
    data: [{ userId, link: '/mes-travaux', ...draft }],
    skipDuplicates: true,
  });
}

// ─── Moteur d'attribution (D227) ─────────────────────────────────────────

interface ResolvedWork {
  evaluation: {
    id: string;
    number: number;
    stageId: string;
    moduleId: string | null;
    versionId: string;
    version: number;
    title: string;
    maxAttempts: number | null;
  };
  /** Leçons de la version publiée, ordre pédagogique. */
  lessons: { id: string; lessonKey: string; title: string; position: number }[];
  dueAt: Date;
}

interface ResolvedTarget {
  moduleId: string;
  versionId: string;
  summary: { slug: string; title: string; version: number };
  works: ResolvedWork[];
}

/**
 * Contenus attribuables : version **publiée** actuelle du module (jamais un brouillon), leçons de
 * cette version, questionnaires publiés du module ou généraux, échéances futures.
 */
async function resolveTarget(
  tx: Prisma.TransactionClient,
  moduleSlug: string,
  works: readonly AssignmentWorkInput[],
  now: Date,
): Promise<ResolvedTarget> {
  const module = await tx.pedagogicalModule.findUnique({
    where: { slug: moduleSlug },
    select: {
      id: true,
      publishedVersion: {
        select: {
          id: true,
          version: true,
          title: true,
          lessons: { select: { id: true, lessonKey: true, title: true, position: true } },
        },
      },
    },
  });
  if (!module?.publishedVersion) {
    throw new UnprocessableEntityException({
      code: 'ASSIGNMENT_LESSON_NOT_PUBLISHED',
      message: 'Ce module n’a pas de version publiée : seuls les contenus publiés s’attribuent.',
    });
  }
  const published = module.publishedVersion;
  const resolved: ResolvedWork[] = [];
  for (const work of works) {
    const dueAt = new Date(work.dueAt);
    if (dueAt <= now) {
      throw new UnprocessableEntityException({
        code: 'INVALID_DUE_AT',
        message: 'La date limite doit être postérieure à maintenant.',
      });
    }
    const lessons = work.lessonIds.map((id) =>
      published.lessons.find((lesson) => lesson.id === id),
    );
    if (lessons.some((lesson) => !lesson)) {
      throw new UnprocessableEntityException({
        code: 'ASSIGNMENT_LESSON_NOT_PUBLISHED',
        message: 'Choisissez des leçons de la version publiée du module (rechargez la page).',
      });
    }
    const evaluation = await tx.evaluation.findUnique({
      where: { id: work.evaluationId },
      include: { publishedVersion: true },
    });
    if (!evaluation?.publishedVersion) {
      throw new UnprocessableEntityException({
        code: 'ASSIGNMENT_EVALUATION_NOT_PUBLISHED',
        message:
          'Ce questionnaire n’a pas de version publiée. Publiez-le d’abord par le circuit habituel.',
      });
    }
    if (evaluation.moduleId !== null && evaluation.moduleId !== module.id) {
      throw new UnprocessableEntityException({
        code: 'ASSIGNMENT_EVALUATION_SCOPE',
        message: 'Ce questionnaire est rattaché à un autre module.',
      });
    }
    resolved.push({
      evaluation: {
        id: evaluation.id,
        number: evaluation.number,
        stageId: evaluation.stageId,
        moduleId: evaluation.moduleId,
        versionId: evaluation.publishedVersion.id,
        version: evaluation.publishedVersion.version,
        title: evaluation.publishedVersion.title,
        maxAttempts: evaluation.publishedVersion.maxAttempts,
      },
      lessons: (lessons as NonNullable<(typeof lessons)[number]>[]).sort(
        (a, b) => a.position - b.position,
      ),
      dueAt,
    });
  }
  return {
    moduleId: module.id,
    versionId: published.id,
    summary: { slug: moduleSlug, title: published.title, version: published.version },
    works: resolved,
  };
}

/** Une publication survenue pendant la demande l'interrompt (jamais une version mélangée). */
async function assertTargetUnchanged(
  tx: Prisma.TransactionClient,
  target: ResolvedTarget,
  work: ResolvedWork,
): Promise<void> {
  const [module, evaluation] = [
    await tx.pedagogicalModule.findUnique({
      where: { id: target.moduleId },
      select: { publishedVersionId: true },
    }),
    await tx.evaluation.findUnique({
      where: { id: work.evaluation.id },
      select: { publishedVersionId: true },
    }),
  ];
  if (
    module?.publishedVersionId !== target.versionId ||
    evaluation?.publishedVersionId !== work.evaluation.versionId
  ) {
    throw new ConflictException({
      code: 'ASSIGNMENT_CONTENT_CHANGED',
      message:
        'Une nouvelle version du module ou du questionnaire vient d’être publiée. Vérifiez à nouveau avant d’attribuer (les travaux déjà créés sont conservés).',
    });
  }
}

/**
 * Contrôle d'un destinataire pour un travail : routier actif, aucun travail ouvert sur ce
 * questionnaire (jamais modifié d'office), aucune copie ouverte, éligibilité existante (étape,
 * dérogation, verrou de rattrapage). Une attribution n'accorde jamais de dérogation.
 */
async function checkRecipient(
  tx: Prisma.TransactionClient,
  profile: Awaited<ReturnType<Prisma.TransactionClient['scoutProfile']['findUnique']>>,
  work: ResolvedWork,
  now: Date,
): Promise<{ code: AssignmentBlockCode; reason: string } | null> {
  if (!profile) return { code: 'SCOUT_PROFILE_NOT_FOUND', reason: 'Routier introuvable.' };
  if (profile.kind !== 'ROUTIER' || !profile.isActive) {
    return {
      code: 'ASSIGNMENT_NOT_ROUTIER',
      reason: 'Un travail ne s’attribue qu’à un routier actif.',
    };
  }
  const open = await tx.learningAssignment.findFirst({
    where: { scoutProfileId: profile.id, evaluationId: work.evaluation.id, closedAt: null },
    select: { dueAt: true },
  });
  if (open) {
    return {
      code: 'ASSIGNMENT_ALREADY_OPEN',
      reason: `Un travail est déjà ouvert sur ce questionnaire (${formatDeadline(open.dueAt.toISOString()).toLowerCase()}). Il n’est pas modifié : prolongez-le ou annulez-le depuis le suivi.`,
    };
  }
  const eligibility = await loadEligibility(tx, {
    profile,
    evaluation: {
      id: work.evaluation.id,
      stageId: work.evaluation.stageId,
      moduleId: work.evaluation.moduleId,
    },
    maxAttempts: work.evaluation.maxAttempts,
    now,
  });
  if (eligibility.openAttempt) {
    return {
      code: 'ASSIGNMENT_ATTEMPT_OPEN',
      reason: `Une copie de ce questionnaire est déjà ouverte (${eligibility.openAttempt.code}) : attendez sa remise ou annulez-la.`,
    };
  }
  if (!eligibility.allowed) {
    return {
      code: 'ASSIGNMENT_NOT_ELIGIBLE',
      reason: `Ne peut pas passer ce questionnaire : ${ELIGIBILITY_LABELS[eligibility.status].toLowerCase()}. Une attribution n’accorde aucune dérogation.`,
    };
  }
  return null;
}

function recipientOf(
  profile: { id: string; firstName: string; lastName: string; userId: string | null } | null,
  fallbackId: string,
) {
  return profile
    ? {
        id: profile.id,
        firstName: profile.firstName,
        lastName: profile.lastName,
        hasAccount: profile.userId !== null,
      }
    : { id: fallbackId, firstName: '', lastName: 'Routier introuvable', hasAccount: false };
}

function workSummary(work: ResolvedWork): AssignmentBatchPreview['works'][number] {
  return {
    evaluation: {
      id: work.evaluation.id,
      code: formatEvaluationCode(work.evaluation.number),
      title: work.evaluation.title,
      version: work.evaluation.version,
      scope: work.evaluation.moduleId ? 'MODULE' : 'GENERAL',
    },
    lessons: work.lessons,
    dueAt: work.dueAt.toISOString(),
  };
}

/** Erreur équivalente à un blocage (attribution unitaire, comportement antérieur à D227). */
function blockException(code: AssignmentBlockCode, message: string) {
  if (code === 'SCOUT_PROFILE_NOT_FOUND') return new NotFoundException({ code, message });
  if (code === 'ASSIGNMENT_ALREADY_OPEN' || code === 'ASSIGNMENT_ATTEMPT_OPEN') {
    return new ConflictException({ code, message });
  }
  return new UnprocessableEntityException({ code, message });
}

/** « Leçon « A » » ou « 3 leçons : « A », « B », « C » ». */
export function lessonsPhrase(titles: readonly string[]): string {
  if (titles.length === 1) return `Leçon « ${titles[0]} »`;
  const shown = titles.slice(0, 3).map((title) => `« ${title} »`);
  const more = titles.length > 3 ? ` et ${titles.length - 3} autre(s)` : '';
  return `${titles.length} leçons : ${shown.join(', ')}${more}`;
}
