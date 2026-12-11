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
  | 'PREPAREE'
  | 'EN_COURS'
  | 'A_CORRIGER'
  | 'SOUMISE'
  | 'VALIDEE'
  | 'REFUSEE'
  | 'ANNULEE';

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
