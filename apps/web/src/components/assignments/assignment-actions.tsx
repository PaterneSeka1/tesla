'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ASSIGNMENT_EVENT_LABELS,
  type Assignment,
  type AssignmentState,
  civilDateAt,
  formatDeadline,
} from '@tesla/shared';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField, fieldA11y } from '@/components/form-field';
import { usePedagogyAction } from '@/components/progression/use-pedagogy-action';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  assignmentQueryOptions,
  cancelAssignment,
  changeAssignmentDue,
} from '@/lib/api/assignments';
import { formatDateTime, fullName } from '@/lib/format';
import { resolveDeadline } from '@/lib/learning/assignment-form';
import { DeadlineFields } from './deadline-fields';

// Actions de suivi d'un travail attribué (D224, D226), communes à la fiche routier et au suivi
// depuis « Cours » : mêmes services, mêmes permissions (l'API revérifie le plein en fonction).

export const ASSIGNMENT_STATE_VARIANT: Record<
  AssignmentState,
  'success' | 'accent' | 'outline' | 'destructive'
> = {
  A_COMMENCER: 'accent',
  EN_COURS: 'accent',
  ECHEANCE_DEPASSEE: 'destructive',
  REMIS: 'success',
  CORRIGE: 'success',
  ANNULE: 'outline',
};

/** Prolongation (ou correction) d'une échéance individuelle, historisée. */
export function ChangeDueDialog({ row }: { row: Assignment }) {
  const action = usePedagogyAction();
  const [deadline, setDeadline] = useState({
    date: civilDateAt(new Date(row.dueAt)),
    time: new Date(row.dueAt).toISOString().slice(11, 16),
  });
  const [reason, setReason] = useState('');
  const who = `${row.scout.firstName} ${row.scout.lastName}`.trim();
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="outline" aria-label={`Modifier l’échéance — ${who}`}>
          Modifier l’échéance
        </Button>
      }
      title="Modifier l’échéance"
      confirmLabel="Enregistrer l’échéance"
      description={
        <>
          <p className="text-sm">
            {who} · échéance actuelle : {formatDeadline(row.dueAt)}.
          </p>
          <DeadlineFields
            id={`due-${row.id}`}
            value={deadline}
            onChange={setDeadline}
            legend="Nouvelle échéance"
          />
          <FormField id={`due-${row.id}-reason`} label="Motif (facultatif)">
            <Textarea
              id={`due-${row.id}-reason`}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </FormField>
        </>
      }
      onConfirm={() => {
        const { dueAt } = resolveDeadline(deadline, new Date());
        return dueAt
          ? action(
              () =>
                changeAssignmentDue(row.id, {
                  dueAt,
                  expectedRevision: row.revision,
                  ...(reason.trim() && { reason: reason.trim() }),
                }),
              { success: 'Échéance modifiée.', error: 'Échéance non modifiée.' },
            )
          : Promise.resolve(false);
      }}
    />
  );
}

/** Annulation motivée : rien n'est supprimé, une copie commencée reste. */
export function CancelDialog({ row }: { row: Assignment }) {
  const action = usePedagogyAction();
  const [reason, setReason] = useState('');
  const id = `cancel-${row.id}`;
  const who = `${row.scout.firstName} ${row.scout.lastName}`.trim();
  const error =
    reason.trim().length > 0 && reason.trim().length < 3 ? '3 caractères au minimum.' : undefined;
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" aria-label={`Annuler l’attribution — ${who}`}>
          Annuler l’attribution
        </Button>
      }
      title="Annuler l’attribution"
      confirmLabel="Annuler l’attribution"
      destructive
      description={
        <>
          <p className="text-sm">
            L’attribution reste dans l’historique. Une copie déjà commencée n’est pas supprimée.
          </p>
          <FormField id={`${id}-reason`} label="Motif" required error={error}>
            <Textarea
              value={reason}
              required
              onChange={(event) => setReason(event.target.value)}
              {...fieldA11y(`${id}-reason`, error)}
            />
          </FormField>
        </>
      }
      onConfirm={() =>
        reason.trim().length >= 3
          ? action(() => cancelAssignment(row.id, { expectedRevision: row.revision, reason }), {
              success: 'Attribution annulée.',
              error: 'Annulation impossible.',
            })
          : Promise.resolve(false)
      }
    />
  );
}

/** Historique (création, prolongations, démarrage, remises, annulation), chargé à l'ouverture. */
export function AssignmentHistory({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({ ...assignmentQueryOptions(id), enabled: open });
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="text-xs">
      <summary className="cursor-pointer text-muted-foreground">Historique</summary>
      {query.isPending && open && <p className="mt-1">Chargement…</p>}
      {query.error && <p className="mt-1 text-destructive">Historique indisponible.</p>}
      {query.data && (
        <ol className="mt-1 space-y-0.5">
          {query.data.events.map((event) => (
            <li key={event.id}>
              {formatDateTime(event.createdAt)} — {ASSIGNMENT_EVENT_LABELS[event.kind]}
              {event.actor && ` (${fullName(event.actor)})`}
              {event.toDueAt && ` : ${formatDeadline(event.toDueAt)}`}
              {event.reason && ` — ${event.reason}`}
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

/** Leçons d'un travail, dans l'ordre, avec l'indicateur de lecture (jamais une maîtrise). */
export function AssignmentLessons({ row }: { row: Assignment }) {
  return (
    <ol className="space-y-0.5 text-sm">
      {row.lessons.map((lesson) => (
        <li key={lesson.lessonKey} className="flex flex-wrap items-baseline gap-x-2">
          <span>
            Leçon {lesson.position + 1} — {lesson.title}
          </span>
          <span className="text-xs text-muted-foreground">
            {lesson.read === null
              ? 'lecture non mesurée (papier)'
              : lesson.read
                ? 'lue'
                : 'non lue'}
          </span>
        </li>
      ))}
    </ol>
  );
}
