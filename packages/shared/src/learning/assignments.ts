import { z } from 'zod';

/**
 * Travaux attribués (D224) : le responsable plein en fonction attribue à un routier une **leçon
 * précise** d'un module publié, un **questionnaire publié** et une **date limite de remise**.
 *
 * - La date limite n'est **pas** une date d'ouverture : l'évaluation est accessible dès
 *   l'attribution (dans les règles d'éligibilité existantes, jamais contournées).
 * - La tentative n'est créée qu'au **démarrage réel** ; l'attribution ne consomme aucun essai.
 * - Règle de délai (serveur seul) : une remise est **à temps** si l'heure de réception serveur est
 *   strictement antérieure à `dueAt` (borne exclusive). L'heure de l'appareil n'est qu'une
 *   métadonnée.
 * - Après l'échéance : réponses conservées, lecture libre, remise fermée jusqu'à une prolongation
 *   par le plein. Aucun zéro, aucun acquis, aucun changement d'étape automatique.
 * - Fuseau d'usage : Africa/Abidjan (UTC+0, sans heure d'été).
 */

export const ASSIGNMENT_TIME_ZONE = 'Africa/Abidjan';

/** Statut enregistré (synchronisé avec l'enum Prisma `LearningAssignmentStatus`). */
export const ASSIGNMENT_STATUSES = ['ACTIVE', 'REMISE', 'ANNULEE'] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

/** État présenté, dérivé (jamais stocké) : statut, tentative liée et échéance. */
export const ASSIGNMENT_STATES = [
  'A_COMMENCER',
  'EN_COURS',
  'ECHEANCE_DEPASSEE',
  'REMIS',
  'CORRIGE',
  'ANNULE',
] as const;
export type AssignmentState = (typeof ASSIGNMENT_STATES)[number];

export const ASSIGNMENT_STATE_LABELS: Record<AssignmentState, string> = {
  A_COMMENCER: 'À commencer',
  EN_COURS: 'En cours',
  ECHEANCE_DEPASSEE: 'Échéance dépassée',
  REMIS: 'Remis, correction en attente',
  CORRIGE: 'Corrigé',
  ANNULE: 'Annulé',
};

export const ASSIGNMENT_EVENT_KINDS = [
  'CREEE',
  'ECHEANCE_MODIFIEE',
  'ANNULEE',
  'DEMARREE',
  'REMISE',
  'REMISE_PAPIER',
  'REMISE_HORS_DELAI',
] as const;
export type AssignmentEventKind = (typeof ASSIGNMENT_EVENT_KINDS)[number];

export const ASSIGNMENT_EVENT_LABELS: Record<AssignmentEventKind, string> = {
  CREEE: 'Travail attribué',
  ECHEANCE_MODIFIEE: 'Échéance modifiée',
  ANNULEE: 'Attribution annulée',
  DEMARREE: 'Évaluation commencée',
  REMISE: 'Copie remise',
  REMISE_PAPIER: 'Copie papier transmise',
  REMISE_HORS_DELAI: 'Remise refusée : échéance dépassée (réponses conservées)',
};

/** Portée du questionnaire au regard de la leçon ciblée (jamais présentée comme exclusive). */
export const ASSIGNMENT_SCOPES = ['MODULE', 'GENERAL'] as const;
export type AssignmentScope = (typeof ASSIGNMENT_SCOPES)[number];
export const ASSIGNMENT_SCOPE_LABELS: Record<AssignmentScope, string> = {
  MODULE: 'Questionnaire du module, pouvant couvrir plusieurs leçons',
  GENERAL: 'Questionnaire de l’étape, non rattaché à ce module',
};

/** Remise acceptée à l'instant `receivedAt` ? Borne exclusive : à `dueAt` exactement, c'est trop tard. */
export function isBeforeDeadline(dueAt: Date, receivedAt: Date): boolean {
  return receivedAt.getTime() < dueAt.getTime();
}

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CIVIL_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Échéance saisie à Abidjan (UTC+0) → instant UTC. Date seule : « au plus tard le jour J »,
 * fermeture le lendemain à 00:00 (borne exclusive). Avec une heure : fermeture à cette heure.
 */
export function deadlineFromCivil(date: string, time?: string | null): Date {
  if (!CIVIL_DATE.test(date)) throw new Error('Date invalide.');
  if (time) {
    if (!CIVIL_TIME.test(time)) throw new Error('Heure invalide.');
    return new Date(`${date}T${time}:00.000Z`);
  }
  const day = new Date(`${date}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day;
}

const dateFr = (instant: Date) =>
  instant.toLocaleDateString('fr-FR', {
    timeZone: ASSIGNMENT_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const timeFr = (instant: Date) =>
  instant.toLocaleTimeString('fr-FR', {
    timeZone: ASSIGNMENT_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * Libellé sans ambiguïté d'une échéance, heure d'Abidjan :
 * - minuit : « À remettre le 20 décembre 2026 au plus tard (fermeture le 21 décembre 2026 à 00:00, heure d’Abidjan) » ;
 * - sinon : « À remettre avant le 20 décembre 2026 à 18:00, heure d’Abidjan ».
 */
export function formatDeadline(dueAtIso: string): string {
  const dueAt = new Date(dueAtIso);
  if (dueAt.getUTCHours() === 0 && dueAt.getUTCMinutes() === 0) {
    const lastDay = new Date(dueAt.getTime() - 1);
    return `À remettre le ${dateFr(lastDay)} au plus tard (fermeture le ${dateFr(dueAt)} à 00:00, heure d’Abidjan)`;
  }
  return `À remettre avant le ${dateFr(dueAt)} à ${timeFr(dueAt)}, heure d’Abidjan`;
}

/** Forme courte pour les listes : « 20 déc. » (dernier jour admis pour une fermeture à minuit). */
export function shortDeadline(dueAtIso: string): string {
  const dueAt = new Date(dueAtIso);
  const shown =
    dueAt.getUTCHours() === 0 && dueAt.getUTCMinutes() === 0
      ? new Date(dueAt.getTime() - 1)
      : dueAt;
  const day = shown.toLocaleDateString('fr-FR', {
    timeZone: ASSIGNMENT_TIME_ZONE,
    day: 'numeric',
    month: 'short',
  });
  return dueAt.getUTCHours() === 0 && dueAt.getUTCMinutes() === 0
    ? day
    : `${day} à ${timeFr(dueAt)}`;
}

/** Statut de tentative (sous-ensemble utile) pour dériver l'état. */
type LinkedAttemptStatus =
  'PREPAREE' | 'EN_COURS' | 'A_CORRIGER' | 'SOUMISE' | 'VALIDEE' | 'REFUSEE' | 'ANNULEE';

/** État présenté (pur, partagé et testé). */
export function assignmentState(
  assignment: { status: AssignmentStatus; dueAt: string },
  attemptStatus: LinkedAttemptStatus | null,
  now: Date,
): AssignmentState {
  if (assignment.status === 'ANNULEE') return 'ANNULE';
  if (assignment.status === 'REMISE') {
    return attemptStatus === 'VALIDEE' || attemptStatus === 'REFUSEE' ? 'CORRIGE' : 'REMIS';
  }
  if (!isBeforeDeadline(new Date(assignment.dueAt), now)) return 'ECHEANCE_DEPASSEE';
  return attemptStatus === 'EN_COURS' || attemptStatus === 'PREPAREE' ? 'EN_COURS' : 'A_COMMENCER';
}

/** Tri des travaux : actifs d'abord, échéance la plus proche d'abord. */
export function compareAssignments(
  a: { status: AssignmentStatus; dueAt: string },
  b: { status: AssignmentStatus; dueAt: string },
): number {
  const rank = (row: { status: AssignmentStatus }) => (row.status === 'ACTIVE' ? 0 : 1);
  return rank(a) - rank(b) || a.dueAt.localeCompare(b.dueAt);
}

// ─── Contrats d'API ─────────────────────────────────────────────────────

const reasonSchema = z.string().trim().max(500);

export const createAssignmentInputSchema = z.object({
  scoutProfileId: z.uuid(),
  moduleSlug: z.string().min(1).max(120),
  /** Leçon de la version publiée actuelle (identifiant physique). */
  lessonId: z.uuid(),
  evaluationId: z.uuid(),
  dueAt: z.iso.datetime(),
  instructions: z.string().trim().max(1000).optional(),
});
export type CreateAssignmentInput = z.infer<typeof createAssignmentInputSchema>;

export const changeAssignmentDueInputSchema = z.object({
  dueAt: z.iso.datetime(),
  expectedRevision: z.number().int().min(1),
  reason: reasonSchema.optional(),
});
export type ChangeAssignmentDueInput = z.infer<typeof changeAssignmentDueInputSchema>;

export const cancelAssignmentInputSchema = z.object({
  expectedRevision: z.number().int().min(1),
  reason: reasonSchema.min(3, 'Indiquez un motif (3 caractères au moins).'),
});
export type CancelAssignmentInput = z.infer<typeof cancelAssignmentInputSchema>;

export const assignmentListQuerySchema = z.object({
  scoutProfileId: z.uuid().optional(),
  /** Suivi depuis « Cours » : travaux d'un module, éventuellement d'une leçon (identité stable). */
  moduleSlug: z.string().min(1).max(120).optional(),
  lessonKey: z.uuid().optional(),
  /** `open` : non remis et non annulés ; `all` : historique compris. */
  status: z.enum(['open', 'all']).default('open'),
});
export type AssignmentListQuery = z.input<typeof assignmentListQuerySchema>;

export const assignmentEventSchema = z.object({
  id: z.uuid(),
  kind: z.enum(ASSIGNMENT_EVENT_KINDS),
  actor: z.object({ id: z.uuid(), firstName: z.string(), lastName: z.string() }).nullable(),
  fromDueAt: z.iso.datetime().nullable(),
  toDueAt: z.iso.datetime().nullable(),
  reason: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AssignmentEvent = z.infer<typeof assignmentEventSchema>;

export const assignmentSchema = z.object({
  id: z.uuid(),
  status: z.enum(ASSIGNMENT_STATUSES),
  state: z.enum(ASSIGNMENT_STATES),
  revision: z.number().int(),
  scout: z.object({
    id: z.uuid(),
    firstName: z.string(),
    lastName: z.string(),
    /** Faux : ni notification numérique ni passation connectée tant que le compte n'est pas rattaché. */
    hasAccount: z.boolean(),
  }),
  module: z.object({ slug: z.string(), title: z.string(), version: z.number().int() }),
  lesson: z.object({
    /** Leçon de la version attribuée. */
    id: z.uuid(),
    lessonKey: z.uuid(),
    title: z.string(),
    position: z.number().int(),
    /** Leçon de même identité dans la version publiée actuelle ; null si elle a été retirée. */
    currentId: z.uuid().nullable(),
    /** Vrai si la version publiée du module a changé depuis l'attribution. */
    newerVersion: z.boolean(),
  }),
  /**
   * Leçons couvertes par le travail (D226), dans l'ordre pédagogique de la version attribuée. La
   * première est `lesson`. `read` : lecture enregistrée par le routier (null : routier sans compte,
   * lecture non mesurable). Lire ne vaut jamais maîtrise ni acquis.
   */
  lessons: z.array(
    z.object({
      id: z.uuid(),
      lessonKey: z.uuid(),
      title: z.string(),
      position: z.number().int(),
      currentId: z.uuid().nullable(),
      read: z.boolean().nullable(),
    }),
  ),
  evaluation: z.object({
    id: z.uuid(),
    code: z.string(),
    title: z.string(),
    version: z.number().int(),
    scope: z.enum(ASSIGNMENT_SCOPES),
  }),
  dueAt: z.iso.datetime(),
  instructions: z.string().nullable(),
  assignedBy: z.object({ id: z.uuid(), firstName: z.string(), lastName: z.string() }),
  createdAt: z.iso.datetime(),
  submittedAt: z.iso.datetime().nullable(),
  /** Remise papier : date déclarée de réalisation saisie par l'encadrement (jamais l'horloge d'un appareil). */
  submissionChannel: z.enum(['EN_LIGNE', 'HORS_LIGNE', 'PAPIER']).nullable(),
  /** À temps (réception serveur < échéance) ; pour le papier, comparaison de la date déclarée. */
  onTime: z.boolean().nullable(),
  attempt: z
    .object({
      id: z.uuid(),
      code: z.string(),
      mode: z.enum(['EN_LIGNE', 'PAPIER', 'HORS_LIGNE']),
      status: z.string(),
    })
    .nullable(),
  /** Réponses conservées après un envoi refusé pour échéance dépassée (à renvoyer après prolongation). */
  heldLate: z.boolean(),
  cancelledAt: z.iso.datetime().nullable(),
  cancelReason: z.string().nullable(),
});
export type Assignment = z.infer<typeof assignmentSchema>;

export const assignmentDetailSchema = assignmentSchema.extend({
  events: z.array(assignmentEventSchema),
});
export type AssignmentDetail = z.infer<typeof assignmentDetailSchema>;

export const assignmentListSchema = z.object({ items: z.array(assignmentSchema) });
export type AssignmentList = z.infer<typeof assignmentListSchema>;

/**
 * Travaux du routier connecté. `linked` faux : compte non rattaché à une fiche routier — aucun
 * travail ne peut lui être attribué tant que le rattachement n'est pas fait (jamais « aucun travail »).
 */
export const myAssignmentsSchema = z.object({
  linked: z.boolean(),
  items: z.array(assignmentSchema),
});
export type MyAssignments = z.infer<typeof myAssignmentsSchema>;

// ─── Attribution groupée (D226) : un seul moteur pour la fiche routier, la leçon et le module ──

/**
 * Un **travail** = un routier, un questionnaire publié, une échéance et une ou plusieurs leçons du
 * module. Les leçons qui partagent un questionnaire forment un seul travail (une seule copie, une
 * seule échéance de remise) : la portée réelle du questionnaire est conservée, aucune
 * correspondance leçon ↔ questionnaire n'est inventée et aucun questionnaire n'est généré.
 */
export const assignmentWorkInputSchema = z.object({
  evaluationId: z.uuid(),
  /** Leçons de la version publiée actuelle (identifiants physiques), ordre indifférent. */
  lessonIds: z.array(z.uuid()).min(1, 'Choisissez au moins une leçon.').max(100),
  dueAt: z.iso.datetime(),
});
export type AssignmentWorkInput = z.infer<typeof assignmentWorkInputSchema>;

const batchBase = z.object({
  moduleSlug: z.string().min(1).max(120),
  scoutProfileIds: z.array(z.uuid()).min(1, 'Choisissez au moins un routier.').max(200),
  works: z.array(assignmentWorkInputSchema).min(1).max(20),
  instructions: z.string().trim().max(1000).optional(),
});

const distinctWorks = (value: z.infer<typeof batchBase>, ctx: z.RefinementCtx) => {
  const evaluations = value.works.map((work) => work.evaluationId);
  if (new Set(evaluations).size !== evaluations.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['works'],
      message: 'Un même questionnaire ne peut former qu’un seul travail.',
    });
  }
  const lessons = value.works.flatMap((work) => work.lessonIds);
  if (new Set(lessons).size !== lessons.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['works'],
      message: 'Une leçon ne peut appartenir qu’à un seul travail.',
    });
  }
  if (new Set(value.scoutProfileIds).size !== value.scoutProfileIds.length) {
    ctx.addIssue({ code: 'custom', path: ['scoutProfileIds'], message: 'Routier en double.' });
  }
};

/** Vérification avant confirmation (aucune écriture). */
export const assignmentBatchPreviewInputSchema = batchBase.superRefine(distinctWorks);
export type AssignmentBatchPreviewInput = z.infer<typeof assignmentBatchPreviewInputSchema>;

/**
 * Création : `requestId` (UUID tiré par le client à l'ouverture du formulaire) rend la demande
 * rejouable sans doublon (double clic, réseau coupé, nouvel envoi après une erreur partielle).
 */
export const assignmentBatchInputSchema = batchBase
  .extend({ requestId: z.uuid() })
  .superRefine(distinctWorks);
export type AssignmentBatchInput = z.infer<typeof assignmentBatchInputSchema>;

/** Causes de blocage d'un destinataire (codes stables, messages affichables). */
export const ASSIGNMENT_BLOCK_CODES = [
  'SCOUT_PROFILE_NOT_FOUND',
  'ASSIGNMENT_NOT_ROUTIER',
  'ASSIGNMENT_ALREADY_OPEN',
  'ASSIGNMENT_ATTEMPT_OPEN',
  'ASSIGNMENT_NOT_ELIGIBLE',
] as const;
export type AssignmentBlockCode = (typeof ASSIGNMENT_BLOCK_CODES)[number];

const workSummarySchema = z.object({
  evaluation: z.object({
    id: z.uuid(),
    code: z.string(),
    title: z.string(),
    version: z.number().int(),
    scope: z.enum(ASSIGNMENT_SCOPES),
  }),
  /** Leçons du travail, dans l'ordre pédagogique du module publié. */
  lessons: z.array(
    z.object({ id: z.uuid(), lessonKey: z.uuid(), title: z.string(), position: z.number().int() }),
  ),
  dueAt: z.iso.datetime(),
});
export type AssignmentWorkSummary = z.infer<typeof workSummarySchema>;

const recipientSchema = z.object({
  id: z.uuid(),
  firstName: z.string(),
  lastName: z.string(),
  hasAccount: z.boolean(),
});

export const assignmentBatchPreviewSchema = z.object({
  module: z.object({ slug: z.string(), title: z.string(), version: z.number().int() }),
  works: z.array(workSummarySchema),
  recipients: z.array(
    z.object({
      scout: recipientSchema,
      /** Un élément par travail, dans l'ordre de `works`. */
      items: z.array(
        z.object({
          evaluationId: z.uuid(),
          eligible: z.boolean(),
          code: z.enum(ASSIGNMENT_BLOCK_CODES).nullable(),
          reason: z.string().nullable(),
        }),
      ),
    }),
  ),
});
export type AssignmentBatchPreview = z.infer<typeof assignmentBatchPreviewSchema>;

export const ASSIGNMENT_BATCH_OUTCOMES = ['CREE', 'DEJA_CREE', 'BLOQUE'] as const;
export type AssignmentBatchOutcome = (typeof ASSIGNMENT_BATCH_OUTCOMES)[number];

/** Résultat détaillé : chaque (routier, travail) est créé, déjà créé par cette demande, ou bloqué. */
export const assignmentBatchResultSchema = z.object({
  requestId: z.uuid(),
  results: z.array(
    z.object({
      scout: recipientSchema,
      evaluationId: z.uuid(),
      outcome: z.enum(ASSIGNMENT_BATCH_OUTCOMES),
      assignmentId: z.uuid().nullable(),
      code: z.enum(ASSIGNMENT_BLOCK_CODES).nullable(),
      reason: z.string().nullable(),
    }),
  ),
});
export type AssignmentBatchResult = z.infer<typeof assignmentBatchResultSchema>;

/**
 * Regroupe des leçons choisies par questionnaire (pur, partagé) : un travail par questionnaire,
 * leçons dans l'ordre pédagogique. `choice` associe chaque leçon retenue à un questionnaire (choisi
 * explicitement par le plein, ou l'unique questionnaire compatible) ; une leçon sans questionnaire
 * est signalée et n'est jamais rattachée d'office.
 */
export function groupLessonsIntoWorks(
  lessons: readonly { id: string; position: number }[],
  choice: Readonly<Record<string, string | undefined>>,
  dueFor: (evaluationId: string) => string | null,
): { works: AssignmentWorkInput[]; missingEvaluation: string[]; missingDue: string[] } {
  const ordered = [...lessons].sort((a, b) => a.position - b.position);
  const byEvaluation = new Map<string, string[]>();
  const missingEvaluation: string[] = [];
  for (const lesson of ordered) {
    const evaluationId = choice[lesson.id];
    if (!evaluationId) {
      missingEvaluation.push(lesson.id);
      continue;
    }
    byEvaluation.set(evaluationId, [...(byEvaluation.get(evaluationId) ?? []), lesson.id]);
  }
  const works: AssignmentWorkInput[] = [];
  const missingDue: string[] = [];
  for (const [evaluationId, lessonIds] of byEvaluation) {
    const dueAt = dueFor(evaluationId);
    if (!dueAt) missingDue.push(evaluationId);
    else works.push({ evaluationId, lessonIds, dueAt });
  }
  return { works, missingEvaluation, missingDue };
}

/** Compteurs de suivi d'une leçon (ou d'un module) — mêmes règles depuis « Cours » et la fiche. */
export interface AssignmentTrackingCounts {
  /** Routiers distincts ayant un travail non annulé couvrant la leçon. */
  scouts: number;
  toStart: number;
  inProgress: number;
  submitted: number;
  overdue: number;
  results: number;
  /** Leçon lue par le routier (comptes rattachés seulement). */
  read: number;
}

export function trackingCounts(
  rows: readonly Pick<Assignment, 'state' | 'scout' | 'lessons'>[],
  lessonKey?: string,
): AssignmentTrackingCounts {
  const counts: AssignmentTrackingCounts = {
    scouts: 0,
    toStart: 0,
    inProgress: 0,
    submitted: 0,
    overdue: 0,
    results: 0,
    read: 0,
  };
  const scouts = new Set<string>();
  for (const row of rows) {
    if (row.state === 'ANNULE') continue;
    const lessons = lessonKey
      ? row.lessons.filter((lesson) => lesson.lessonKey === lessonKey)
      : row.lessons;
    if (lessons.length === 0) continue;
    scouts.add(row.scout.id);
    if (row.state === 'A_COMMENCER') counts.toStart++;
    else if (row.state === 'EN_COURS') counts.inProgress++;
    else if (row.state === 'ECHEANCE_DEPASSEE') counts.overdue++;
    else if (row.state === 'REMIS') counts.submitted++;
    else if (row.state === 'CORRIGE') {
      counts.submitted++;
      counts.results++;
    }
    counts.read += lessons.filter((lesson) => lesson.read === true).length;
  }
  counts.scouts = scouts.size;
  return counts;
}

/**
 * Prochaine leçon recommandée d'un travail : la première non lue dans l'ordre pédagogique, sinon
 * aucune (toutes lues : place à l'évaluation). Ne verrouille rien : toutes restent ouvertes.
 */
export function nextAssignedLesson<T extends { position: number; read: boolean | null }>(
  lessons: readonly T[],
): T | null {
  return [...lessons].sort((a, b) => a.position - b.position).find((l) => l.read !== true) ?? null;
}
