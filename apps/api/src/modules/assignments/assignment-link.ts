import { ConflictException } from '@nestjs/common';
import { formatDeadline, isBeforeDeadline } from '@tesla/shared';
import { type Prisma } from '../../generated/prisma/client.js';

/**
 * Raccordement des travaux attribués (D224) aux tentatives existantes. Fonctions appelées **dans la
 * transaction** des services d'évaluation (démarrage en ligne, préparation hors ligne ou papier,
 * remise, synchronisation) : une seule règle d'échéance pour tous les chemins, y compris les liens
 * directs et le mode jeu (qui passent par les mêmes routes de tentative).
 */

export interface OpenAssignment {
  id: string;
  dueAt: Date;
  attemptId: string | null;
  evaluationVersionId: string;
}

/** Travail ouvert du routier pour ce questionnaire, verrouillé (FOR UPDATE), ou null. */
export async function lockOpenAssignment(
  tx: Prisma.TransactionClient,
  scoutProfileId: string,
  evaluationId: string,
): Promise<OpenAssignment | null> {
  const rows = await tx.$queryRaw<
    { id: string; due_at: Date; attempt_id: string | null; evaluation_version_id: string }[]
  >`SELECT id, due_at, attempt_id, evaluation_version_id FROM learning_assignments
    WHERE scout_profile_id = ${scoutProfileId}::uuid AND evaluation_id = ${evaluationId}::uuid
      AND closed_at IS NULL
    FOR UPDATE`;
  const row = rows[0];
  return row
    ? {
        id: row.id,
        dueAt: row.due_at,
        attemptId: row.attempt_id,
        evaluationVersionId: row.evaluation_version_id,
      }
    : null;
}

/** Travail ouvert lié à cette tentative, verrouillé, ou null. */
export async function lockAssignmentOfAttempt(
  tx: Prisma.TransactionClient,
  attemptId: string,
): Promise<OpenAssignment | null> {
  const rows = await tx.$queryRaw<
    { id: string; due_at: Date; attempt_id: string | null; evaluation_version_id: string }[]
  >`SELECT id, due_at, attempt_id, evaluation_version_id FROM learning_assignments
    WHERE attempt_id = ${attemptId}::uuid AND closed_at IS NULL
    FOR UPDATE`;
  const row = rows[0];
  return row
    ? {
        id: row.id,
        dueAt: row.due_at,
        attemptId: row.attempt_id,
        evaluationVersionId: row.evaluation_version_id,
      }
    : null;
}

export function assignmentOverdue(dueAt: Date): ConflictException {
  return new ConflictException({
    code: 'ASSIGNMENT_DEADLINE_PASSED',
    message: `La date limite de ce travail est dépassée (${formatDeadline(dueAt.toISOString()).toLowerCase()}). Vos réponses sont conservées : demandez une prolongation au responsable.`,
  });
}

/**
 * Avant de créer une tentative : un travail ouvert dont l'échéance est passée ferme la remise
 * (aucune nouvelle copie ne peut le solder par contournement). Renvoie la version du questionnaire
 * à utiliser : celle retenue à l'attribution, sinon la version publiée.
 */
export function versionForNewAttempt(
  assignment: OpenAssignment | null,
  publishedVersionId: string,
  now: Date,
): string {
  if (!assignment) return publishedVersionId;
  if (!isBeforeDeadline(assignment.dueAt, now)) throw assignmentOverdue(assignment.dueAt);
  return assignment.evaluationVersionId;
}

/**
 * Après la création d'une tentative : la rattacher au travail ouvert (première tentative, ou
 * remplacement d'une tentative annulée : bascule papier, rejet). Jamais une tentative libre ou
 * antérieure adoptée silencieusement : seules les tentatives créées pendant le travail sont liées.
 */
export async function linkAttempt(
  tx: Prisma.TransactionClient,
  assignment: OpenAssignment | null,
  attemptId: string,
  actorId: string,
): Promise<void> {
  if (!assignment) return;
  if (assignment.attemptId) {
    const previous = await tx.evaluationAttempt.findUnique({
      where: { id: assignment.attemptId },
      select: { status: true },
    });
    if (previous && previous.status !== 'ANNULEE') return;
  }
  await tx.learningAssignment.update({
    where: { id: assignment.id },
    data: { attemptId },
  });
  await tx.learningAssignmentEvent.create({
    data: { assignmentId: assignment.id, kind: 'DEMARREE', actorId },
  });
}

/** Remise acceptée (dans la transaction de remise) : le travail est clos, à temps par construction. */
export async function closeOnSubmission(
  tx: Prisma.TransactionClient,
  assignment: OpenAssignment,
  channel: 'EN_LIGNE' | 'HORS_LIGNE',
  receivedAt: Date,
  actorId: string,
): Promise<void> {
  await tx.learningAssignment.update({
    where: { id: assignment.id },
    data: {
      status: 'REMISE',
      submittedAt: receivedAt,
      submissionChannel: channel,
      closedAt: receivedAt,
    },
  });
  await tx.learningAssignmentEvent.create({
    data: { assignmentId: assignment.id, kind: 'REMISE', actorId },
  });
}

/** Trace d'un envoi refusé pour échéance dépassée (réponses conservées). */
export async function recordLateRefusal(
  tx: Prisma.TransactionClient,
  assignmentId: string,
  actorId: string,
): Promise<void> {
  await tx.learningAssignmentEvent.create({
    data: { assignmentId, kind: 'REMISE_HORS_DELAI', actorId },
  });
}

/**
 * Copie papier transmise (D161) : le travail est clos avec la **date de réalisation déclarée** par
 * l'encadrement (jamais l'horloge d'un appareil) ; la comparaison à l'échéance reste indicative et
 * n'entraîne aucune sanction.
 */
export async function closeOnPaperTransmission(
  tx: Prisma.TransactionClient,
  attemptId: string,
  completedAt: Date,
  actorId: string,
): Promise<void> {
  const assignment = await lockAssignmentOfAttempt(tx, attemptId);
  if (!assignment) return;
  await tx.learningAssignment.update({
    where: { id: assignment.id },
    data: {
      status: 'REMISE',
      submittedAt: completedAt,
      submissionChannel: 'PAPIER',
      closedAt: new Date(),
    },
  });
  await tx.learningAssignmentEvent.create({
    data: { assignmentId: assignment.id, kind: 'REMISE_PAPIER', actorId },
  });
}
