import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type Assignment,
  type AssignmentDetail,
  type AssignmentList,
  assignmentListQuerySchema,
  assignmentState,
  cancelAssignmentInputSchema,
  changeAssignmentDueInputSchema,
  compareAssignments,
  createAssignmentInputSchema,
  ELIGIBILITY_LABELS,
  formatDeadline,
  isBeforeDeadline,
  type MyAssignments,
  type NotificationKind,
} from '@tesla/shared';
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

function toAssignment(row: AssignmentRow, now: Date): Assignment {
  const current = row.module.publishedVersion;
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

  async create(actor: Actor, input: unknown): Promise<AssignmentDetail> {
    assertCan(actor, 'assignment.manage');
    const data = parseInput(createAssignmentInputSchema, input);
    const now = new Date();
    const dueAt = new Date(data.dueAt);
    if (dueAt <= now) {
      throw new UnprocessableEntityException({
        code: 'INVALID_DUE_AT',
        message: 'La date limite doit être postérieure à maintenant.',
      });
    }
    let id: string;
    try {
      id = await this.prisma.$transaction(async (tx) => {
        await assertCanAtWrite(tx, actor, 'assignment.manage');
        // Sérialise les attributions concurrentes pour ce routier (double clic, deux onglets).
        await tx.$queryRaw`SELECT id FROM scout_profiles WHERE id = ${data.scoutProfileId}::uuid FOR UPDATE`;
        const profile = await tx.scoutProfile.findUnique({ where: { id: data.scoutProfileId } });
        if (!profile) {
          throw new NotFoundException({
            code: 'SCOUT_PROFILE_NOT_FOUND',
            message: 'Routier introuvable.',
          });
        }
        if (profile.kind !== 'ROUTIER' || !profile.isActive) {
          throw new UnprocessableEntityException({
            code: 'ASSIGNMENT_NOT_ROUTIER',
            message: 'Un travail ne s’attribue qu’à un routier actif.',
          });
        }
        const module = await tx.pedagogicalModule.findUnique({
          where: { slug: data.moduleSlug },
          select: {
            id: true,
            publishedVersion: {
              select: {
                id: true,
                lessons: {
                  where: { id: data.lessonId },
                  select: { id: true, lessonKey: true, title: true },
                },
              },
            },
          },
        });
        const lesson = module?.publishedVersion?.lessons[0];
        if (!module?.publishedVersion || !lesson) {
          throw new UnprocessableEntityException({
            code: 'ASSIGNMENT_LESSON_NOT_PUBLISHED',
            message: 'Choisissez une leçon de la version publiée du module.',
          });
        }
        const evaluation = await tx.evaluation.findUnique({
          where: { id: data.evaluationId },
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
        const eligibility = await loadEligibility(tx, {
          profile,
          evaluation,
          maxAttempts: evaluation.publishedVersion.maxAttempts,
          now,
        });
        if (eligibility.openAttempt) {
          throw new ConflictException({
            code: 'ASSIGNMENT_ATTEMPT_OPEN',
            message: `Une copie de ce questionnaire est déjà ouverte pour ce routier (${eligibility.openAttempt.code}) : attendez sa remise ou annulez-la avant d’attribuer ce travail.`,
          });
        }
        if (!eligibility.allowed) {
          // Une attribution n'est jamais une dérogation : la cause est expliquée, la résolution
          // (dérogation existante, par exemple) reste une action explicite du plein.
          throw new UnprocessableEntityException({
            code: 'ASSIGNMENT_NOT_ELIGIBLE',
            message: `Ce routier ne peut pas passer ce questionnaire : ${ELIGIBILITY_LABELS[eligibility.status].toLowerCase()}. Une attribution n’accorde aucune dérogation.`,
          });
        }
        const created = await tx.learningAssignment.create({
          data: {
            scoutProfileId: profile.id,
            moduleId: module.id,
            moduleVersionId: module.publishedVersion.id,
            lessonId: lesson.id,
            lessonKey: lesson.lessonKey,
            lessonTitle: lesson.title,
            evaluationId: evaluation.id,
            evaluationVersionId: evaluation.publishedVersion.id,
            dueAt,
            instructions: data.instructions || null,
            assignedById: actor.userId,
          },
        });
        await tx.learningAssignmentEvent.create({
          data: { assignmentId: created.id, kind: 'CREEE', actorId: actor.userId, toDueAt: dueAt },
        });
        await tx.auditLog.create({
          data: {
            actorId: actor.userId,
            action: 'assignment.created',
            entityType: 'LearningAssignment',
            entityId: created.id,
            metadata: { scoutProfileId: profile.id, evaluationId: evaluation.id },
          },
        });
        await notify(tx, profile.userId, {
          kind: 'TRAVAIL_ATTRIBUE',
          title: 'Nouveau travail à réaliser',
          body: `Leçon « ${lesson.title} » et son évaluation. ${formatDeadline(dueAt.toISOString())}.`,
          dedupeKey: `assignment:${created.id}:created`,
        });
        return created.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'ASSIGNMENT_ALREADY_OPEN',
          message: 'Un travail est déjà ouvert pour ce routier sur ce questionnaire.',
        });
      }
      throw error;
    }
    return this.detail(actor, id);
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
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: 'assignment.due_changed',
          entityType: 'LearningAssignment',
          entityId: id,
          metadata: { from: current.dueAt.toISOString(), to: dueAt.toISOString() },
        },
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
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: 'assignment.cancelled',
          entityType: 'LearningAssignment',
          entityId: id,
        },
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
    const { scoutProfileId, status } = parseInput(assignmentListQuerySchema, query);
    const rows = await this.prisma.learningAssignment.findMany({
      where: {
        ...(scoutProfileId && { scoutProfileId }),
        ...(status === 'open' && { closedAt: null }),
      },
      include: assignmentInclude,
      orderBy: { dueAt: 'asc' },
      take: 200,
    });
    const now = new Date();
    return { items: rows.map((row) => toAssignment(row, now)).sort(compareAssignments) };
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
      ...toAssignment(row, new Date()),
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
    return {
      linked: true,
      items: rows.map((row) => toAssignment(row, now)).sort(compareAssignments),
    };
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
