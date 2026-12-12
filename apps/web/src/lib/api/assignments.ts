import { queryOptions } from '@tanstack/react-query';
import {
  type AssignmentBatchInput,
  assignmentBatchPreviewSchema,
  type AssignmentBatchPreviewInput,
  assignmentBatchResultSchema,
  type AssignmentListQuery,
  assignmentDetailSchema,
  assignmentListSchema,
  assignmentSchema,
  type CancelAssignmentInput,
  type ChangeAssignmentDueInput,
  type CreateAssignmentInput,
  myAssignmentsSchema,
} from '@tesla/shared';
import { apiFetch, apiSend, toQueryString } from './client';

// Travaux attribués (D224) : le plein en fonction attribue une leçon et un questionnaire publiés à
// un routier, avec une échéance de remise appréciée par le serveur (jamais l'horloge de l'appareil).

export const assignmentsQueryOptions = (query: AssignmentListQuery) =>
  queryOptions({
    queryKey: ['assignments', 'list', query],
    queryFn: () => apiFetch(`/assignments${toQueryString(query)}`, assignmentListSchema),
  });

export const assignmentQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ['assignments', 'detail', id],
    queryFn: () => apiFetch(`/assignments/${id}`, assignmentDetailSchema),
  });

export const myAssignmentsQueryOptions = queryOptions({
  queryKey: ['assignments', 'me'],
  queryFn: () => apiFetch('/me/assignments', myAssignmentsSchema),
});

export const createAssignment = (input: CreateAssignmentInput) =>
  apiSend('POST', '/assignments', assignmentSchema, input);

export const changeAssignmentDue = (id: string, input: ChangeAssignmentDueInput) =>
  apiSend('POST', `/assignments/${id}/due`, assignmentSchema, input);

export const cancelAssignment = (id: string, input: CancelAssignmentInput) =>
  apiSend('POST', `/assignments/${id}/cancel`, assignmentSchema, input);

/** Renvoi de la copie conservée par le serveur après un envoi tardif, une fois l'échéance prolongée. */
export const submitHeldAssignment = (id: string) =>
  apiSend('POST', `/me/assignments/${id}/submit`, myAssignmentsSchema);

/**
 * Attribution groupée (D227), moteur unique des trois méthodes : vérification sans écriture, puis
 * création rejouable (`requestId`). Décision officielle : jamais mise en file hors ligne.
 */
export const previewAssignmentBatch = (input: AssignmentBatchPreviewInput) =>
  apiSend('POST', '/assignments/batch/preview', assignmentBatchPreviewSchema, input);

export const createAssignmentBatch = (input: AssignmentBatchInput) =>
  apiSend('POST', '/assignments/batch', assignmentBatchResultSchema, input);
