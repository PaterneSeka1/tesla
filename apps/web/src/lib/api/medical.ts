import { queryOptions } from '@tanstack/react-query';
import {
  medicalDirectorySchema,
  type MedicalDirectoryQuery,
  medicalRecordSchema,
  type SaveMedicalRecordInput,
} from '@tesla/shared';
import { z } from 'zod';
import { env } from '@/lib/env';
import { apiFetch, apiSend, toQueryString } from './client';

// Fiche médicale personnelle (D135–D137) : routes `/me/` jamais conservées sur l'appareil
// (exclusion dans `offline/repository.ts`), jamais rejouées hors ligne, jamais préparées.

export const medicalRecordQueryOptions = queryOptions({
  queryKey: ['me', 'medical-record'],
  queryFn: () => apiFetch('/me/medical-record', medicalRecordSchema, { cache: 'no-store' }),
  // Donnée sensible : pas de conservation en mémoire après la sortie de l'écran.
  gcTime: 0,
});

export const saveMedicalRecord = (input: SaveMedicalRecordInput) =>
  apiSend('PUT', '/me/medical-record', medicalRecordSchema, input);

export const deleteMedicalRecord = (expectedRevision: number) =>
  apiSend('DELETE', '/me/medical-record', z.null(), { expectedRevision });

/** PDF A4 du titulaire connecté (aucun identifiant dans l'adresse). */
export const medicalRecordPdfUrl = () => `${env.NEXT_PUBLIC_API_URL}/me/medical-record/pdf`;

// Consultation par le responsable plein en fonction (D225) : lecture seule, jamais conservée sur
// l'appareil (exclusion `/medical-records/`), ni en mémoire après la sortie de l'écran.

export const medicalDirectoryQueryOptions = (query: MedicalDirectoryQuery) =>
  queryOptions({
    queryKey: ['medical-directory', 'list', query],
    queryFn: () =>
      apiFetch(`/medical-records/holders${toQueryString(query)}`, medicalDirectorySchema, {
        cache: 'no-store',
      }),
    gcTime: 0,
  });

export const medicalHolderRecordQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: ['medical-directory', 'detail', userId],
    queryFn: () =>
      apiFetch(`/medical-records/holders/${userId}`, medicalRecordSchema, { cache: 'no-store' }),
    gcTime: 0,
    retry: false,
  });
