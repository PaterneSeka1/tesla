'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ASSIGNMENT_EVENT_LABELS,
  ASSIGNMENT_STATE_LABELS,
  type Assignment,
  type AssignmentState,
  civilDateAt,
  deadlineFromCivil,
  formatDeadline,
  isBeforeDeadline,
} from '@tesla/shared';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField, fieldA11y } from '@/components/form-field';
import { usePedagogyAction } from '@/components/progression/use-pedagogy-action';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  assignmentQueryOptions,
  assignmentsQueryOptions,
  cancelAssignment,
  changeAssignmentDue,
  createAssignment,
} from '@/lib/api/assignments';
import { editorEvaluationsQueryOptions } from '@/lib/api/evaluations';
import { catalogModuleQueryOptions, catalogQueryOptions } from '@/lib/api/modules';
import { formatDateTime, fullName } from '@/lib/format';

// Travaux attribués (D224) : réservé au responsable plein en fonction (`assignment.manage`, revérifié
// par l'API dans la transaction). Attribuer ne crée aucune tentative, ne débloque rien d'autre que le
// questionnaire choisi et ne change ni l'étape, ni les acquis, ni les rattrapages.

const STATE_VARIANT: Record<AssignmentState, 'success' | 'accent' | 'outline' | 'destructive'> = {
  A_COMMENCER: 'accent',
  EN_COURS: 'accent',
  ECHEANCE_DEPASSEE: 'destructive',
  REMIS: 'success',
  CORRIGE: 'success',
  ANNULE: 'outline',
};

/** Échéance saisie : date civile (heure d'Abidjan = UTC) et heure facultative. */
function useDeadlineFields(prefix: string, initial?: string) {
  const today = civilDateAt(new Date());
  const [date, setDate] = useState(initial ? civilDateAt(new Date(initial)) : '');
  const [time, setTime] = useState(initial ? new Date(initial).toISOString().slice(11, 16) : '');
  let dueAt: string | null = null;
  let error: string | undefined;
  if (date) {
    try {
      const value = deadlineFromCivil(date, time || null);
      if (!isBeforeDeadline(value, new Date())) error = 'L’échéance doit être dans le futur.';
      else dueAt = value.toISOString();
    } catch {
      error = 'Date ou heure invalide.';
    }
  }
  const fields = (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField
        id={`${prefix}-date`}
        label="Date limite"
        required
        error={error}
        hint="Sans heure : remise possible jusqu’à la fin de la journée (heure d’Abidjan)."
      >
        <Input
          type="date"
          min={today}
          value={date}
          required
          onChange={(event) => setDate(event.target.value)}
          {...fieldA11y(
            `${prefix}-date`,
            error,
            'Sans heure : remise possible jusqu’à la fin de la journée (heure d’Abidjan).',
          )}
        />
      </FormField>
      <FormField id={`${prefix}-time`} label="Heure limite (facultative)">
        <Input
          id={`${prefix}-time`}
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
        />
      </FormField>
    </div>
  );
  return { dueAt, fields, preview: dueAt ? formatDeadline(dueAt) : null };
}

function CreateDialog({ scoutId, hasAccount }: { scoutId: string; hasAccount: boolean }) {
  const action = usePedagogyAction();
  const [moduleSlug, setModuleSlug] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [evaluationId, setEvaluationId] = useState('');
  const [instructions, setInstructions] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const deadline = useDeadlineFields('assign');
  const modules = useQuery(catalogQueryOptions({ pageSize: 100 }));
  const moduleDetail = useQuery({
    ...catalogModuleQueryOptions(moduleSlug),
    enabled: !!moduleSlug,
  });
  const evaluations = useQuery(
    editorEvaluationsQueryOptions({ status: 'published', pageSize: 100 }),
  );
  // Questionnaires du module choisi, puis questionnaires généraux (sans module).
  const choices = (evaluations.data?.items ?? []).filter(
    (row) => row.published && (!row.module || row.module.slug === moduleSlug),
  );
  const ready = !!moduleSlug && !!lessonId && !!evaluationId && !!deadline.dueAt;

  return (
    <ConfirmDialog
      trigger={<Button size="sm">Attribuer une leçon</Button>}
      title="Attribuer une leçon"
      confirmLabel="Attribuer"
      description={
        <>
          <p className="text-sm text-muted-foreground">
            Le questionnaire est accessible immédiatement. L’échéance est une date de remise : la
            leçon reste lisible après, et aucun zéro, acquis ou changement d’étape n’est
            automatique.
          </p>
          {(modules.error || evaluations.error) && (
            <p role="alert" className="text-sm text-destructive">
              Impossible de charger les modules ou questionnaires publiés.
            </p>
          )}
          <FormField id="assign-module" label="Module publié" required>
            <NativeSelect
              id="assign-module"
              required
              value={moduleSlug}
              onChange={(event) => {
                setModuleSlug(event.target.value);
                setLessonId('');
                setEvaluationId('');
              }}
            >
              <option value="">Choisir un module</option>
              {modules.data?.items.map((row) => (
                <option key={row.slug} value={row.slug}>
                  {row.code} — {row.title}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="assign-lesson" label="Leçon" required>
            <NativeSelect
              id="assign-lesson"
              required
              disabled={!moduleDetail.data}
              value={lessonId}
              onChange={(event) => setLessonId(event.target.value)}
            >
              <option value="">
                {moduleSlug ? 'Choisir une leçon' : 'Choisir d’abord un module'}
              </option>
              {moduleDetail.data?.lessons.map((lesson, index) => (
                <option key={lesson.id} value={lesson.id}>
                  {index + 1}. {lesson.title}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            id="assign-evaluation"
            label="Questionnaire publié"
            required
            hint={
              moduleSlug && evaluations.data && choices.length === 0
                ? 'Aucun questionnaire publié pour ce module ni de questionnaire général.'
                : undefined
            }
          >
            <NativeSelect
              id="assign-evaluation"
              required
              disabled={!moduleSlug}
              value={evaluationId}
              onChange={(event) => setEvaluationId(event.target.value)}
            >
              <option value="">Choisir un questionnaire</option>
              {choices.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code} — {row.published?.title ?? row.latest.title}
                  {row.module ? '' : ' (général)'}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {deadline.fields}
          {deadline.preview && (
            <p className="text-sm" aria-live="polite">
              {deadline.preview}.
            </p>
          )}
          <FormField id="assign-instructions" label="Consigne (facultative)">
            <Textarea
              id="assign-instructions"
              maxLength={1000}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
            />
          </FormField>
          {!hasAccount && (
            <p className="text-sm text-muted-foreground">
              Routier sans compte : aucune notification ; la copie se fait sur papier.
            </p>
          )}
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
        </>
      }
      onConfirm={async () => {
        if (!ready || !deadline.dueAt) {
          setFailure('Choisissez le module, la leçon, le questionnaire et une échéance future.');
          return false;
        }
        setFailure(null);
        const ok = await action(
          () =>
            createAssignment({
              scoutProfileId: scoutId,
              moduleSlug,
              lessonId,
              evaluationId,
              dueAt: deadline.dueAt!,
              ...(instructions.trim() && { instructions: instructions.trim() }),
            }),
          { success: 'Leçon attribuée.', error: 'Attribution impossible.' },
        );
        if (ok) {
          setModuleSlug('');
          setLessonId('');
          setEvaluationId('');
          setInstructions('');
        }
        return ok;
      }}
    />
  );
}

function ChangeDueDialog({ row }: { row: Assignment }) {
  const action = usePedagogyAction();
  const deadline = useDeadlineFields(`due-${row.id}`, row.dueAt);
  const [reason, setReason] = useState('');
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="outline">
          Modifier l’échéance
        </Button>
      }
      title="Modifier l’échéance"
      confirmLabel="Enregistrer l’échéance"
      description={
        <>
          <p className="text-sm">Échéance actuelle : {formatDeadline(row.dueAt)}.</p>
          {deadline.fields}
          {deadline.preview && (
            <p className="text-sm" aria-live="polite">
              Nouvelle échéance : {deadline.preview}.
            </p>
          )}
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
      onConfirm={() =>
        deadline.dueAt
          ? action(
              () =>
                changeAssignmentDue(row.id, {
                  dueAt: deadline.dueAt!,
                  expectedRevision: row.revision,
                  ...(reason.trim() && { reason: reason.trim() }),
                }),
              { success: 'Échéance modifiée.', error: 'Échéance non modifiée.' },
            )
          : Promise.resolve(false)
      }
    />
  );
}

function CancelDialog({ row }: { row: Assignment }) {
  const action = usePedagogyAction();
  const [reason, setReason] = useState('');
  const id = `cancel-${row.id}`;
  const error =
    reason.trim().length > 0 && reason.trim().length < 3 ? '3 caractères au minimum.' : undefined;
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost">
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

function History({ id }: { id: string }) {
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

/** Section de la fiche routier : attribuer, suivre, prolonger ou annuler un travail. */
export function AssignmentsSection({
  scoutId,
  hasAccount,
}: {
  scoutId: string;
  hasAccount: boolean;
}) {
  const [scope, setScope] = useState<'open' | 'all'>('open');
  const query = useQuery(assignmentsQueryOptions({ scoutProfileId: scoutId, status: scope }));
  const rows = query.data?.items ?? [];
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Leçons attribuées</CardTitle>
        <CreateDialog scoutId={scoutId} hasAccount={hasAccount} />
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex gap-2" role="group" aria-label="Travaux affichés">
          <Button
            size="sm"
            variant={scope === 'open' ? 'secondary' : 'ghost'}
            aria-pressed={scope === 'open'}
            onClick={() => setScope('open')}
          >
            En cours
          </Button>
          <Button
            size="sm"
            variant={scope === 'all' ? 'secondary' : 'ghost'}
            aria-pressed={scope === 'all'}
            onClick={() => setScope('all')}
          >
            Historique complet
          </Button>
        </div>
        {query.isPending && <TableSkeleton rows={2} />}
        {query.error && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
        {query.data && rows.length === 0 && (
          <p className="text-muted-foreground">
            {scope === 'open' ? 'Aucune leçon attribuée en cours.' : 'Aucune leçon attribuée.'}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.id} className="space-y-1 rounded-lg border p-3">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {row.lesson.title}
                  <Badge variant={STATE_VARIANT[row.state]}>
                    {ASSIGNMENT_STATE_LABELS[row.state]}
                  </Badge>
                  {row.onTime === false && <Badge variant="outline">Remis hors délai</Badge>}
                  {row.heldLate && row.status === 'ACTIVE' && (
                    <Badge variant="outline">Copie conservée après l’échéance</Badge>
                  )}
                </p>
                <p className="text-muted-foreground">
                  {row.module.title} · Questionnaire {row.evaluation.code} — {row.evaluation.title}
                </p>
                <p>{formatDeadline(row.dueAt)}.</p>
                {row.instructions && <p className="break-words">Consigne : {row.instructions}</p>}
                {row.cancelReason && <p>Motif d’annulation : {row.cancelReason}</p>}
                {row.attempt && (
                  <p className="text-xs text-muted-foreground">Copie {row.attempt.code}</p>
                )}
                {row.status === 'ACTIVE' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <ChangeDueDialog row={row} />
                    <CancelDialog row={row} />
                  </div>
                )}
                <History id={row.id} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
