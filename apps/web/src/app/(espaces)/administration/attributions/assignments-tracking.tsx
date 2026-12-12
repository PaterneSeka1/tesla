'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ASSIGNMENT_STATE_LABELS,
  ASSIGNMENT_STATES,
  type Assignment,
  type AssignmentState,
  shortDeadline,
  trackingCounts,
} from '@tesla/shared';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import {
  ASSIGNMENT_STATE_VARIANT,
  AssignmentHistory,
  AssignmentLessons,
  CancelDialog,
  ChangeDueDialog,
} from '@/components/assignments/assignment-actions';
import { RequirePermission } from '@/components/auth/require-permission';
import { useSessionUser } from '@/components/auth/session-gate';
import { FormField } from '@/components/form-field';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { assignmentsQueryOptions } from '@/lib/api/assignments';
import { catalogModuleQueryOptions, catalogQueryOptions } from '@/lib/api/modules';
import { filterAssignments } from '@/lib/learning/assignment-form';

// Suivi des travaux attribués (D226), plein en fonction. Même liste (`GET /assignments`), mêmes
// compteurs (`trackingCounts`) et mêmes actions que la fiche routier : une seule source de vérité.

const isState = (value: string | null): value is AssignmentState =>
  (ASSIGNMENT_STATES as readonly string[]).includes(value ?? '');

export function AssignmentsTracking() {
  const user = useSessionUser();
  return (
    <RequirePermission user={user} permission="assignment.manage">
      <Tracking />
    </RequirePermission>
  );
}

function Tracking() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const moduleSlug = params.get('module') ?? '';
  const lessonKey = params.get('lecon') ?? '';
  const [search, setSearch] = useState('');
  const deferred = useDeferredValue(search);
  const [state, setState] = useState<AssignmentState | ''>(
    isState(params.get('etat')) ? (params.get('etat') as AssignmentState) : '',
  );

  // Module et leçon dans l'adresse : partage et retour depuis « Cours » sans perte de contexte.
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'module') next.delete('lecon');
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const modules = useQuery(catalogQueryOptions({ pageSize: 100 }));
  const moduleDetail = useQuery({
    ...catalogModuleQueryOptions(moduleSlug),
    enabled: !!moduleSlug,
  });
  const query = useQuery(
    assignmentsQueryOptions({
      status: 'all',
      ...(moduleSlug && { moduleSlug }),
      ...(moduleSlug && lessonKey && { lessonKey }),
    }),
  );
  const rows = filterAssignments(query.data?.items ?? [], { search: deferred, state });
  const counts = trackingCounts(rows, lessonKey || undefined);

  return (
    <div className="space-y-4">
      {moduleSlug && (
        <p className="text-sm">
          <Link href={`/modules/${moduleSlug}#attributions`} className="underline">
            Retour au cours
          </Link>
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField id="tracking-module" label="Module">
          <NativeSelect
            id="tracking-module"
            value={moduleSlug}
            onChange={(event) => setParam('module', event.target.value)}
          >
            <option value="">Tous les modules</option>
            {modules.data?.items.map((row) => (
              <option key={row.slug} value={row.slug}>
                {row.code} — {row.title}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="tracking-lesson" label="Leçon">
          <NativeSelect
            id="tracking-lesson"
            value={lessonKey}
            disabled={!moduleSlug}
            onChange={(event) => setParam('lecon', event.target.value)}
          >
            <option value="">
              {moduleSlug ? 'Toutes les leçons' : 'Choisir d’abord un module'}
            </option>
            {moduleDetail.data?.lessons.map((lesson, index) =>
              lesson.lessonKey ? (
                <option key={lesson.lessonKey} value={lesson.lessonKey}>
                  {index + 1}. {lesson.title}
                </option>
              ) : null,
            )}
          </NativeSelect>
        </FormField>
        <FormField id="tracking-search" label="Routier">
          <Input
            id="tracking-search"
            type="search"
            value={search}
            placeholder="Nom ou prénom"
            onChange={(event) => setSearch(event.target.value)}
          />
        </FormField>
        <FormField id="tracking-state" label="État">
          <NativeSelect
            id="tracking-state"
            value={state}
            onChange={(event) => setState(event.target.value as AssignmentState | '')}
          >
            <option value="">Tous les états</option>
            {ASSIGNMENT_STATES.map((value) => (
              <option key={value} value={value}>
                {ASSIGNMENT_STATE_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>

      {query.isPending && <TableSkeleton rows={4} />}
      {query.error && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          <dl
            aria-label="Synthèse du suivi"
            className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-7"
          >
            {(
              [
                ['Routiers concernés', counts.scouts],
                ['À commencer', counts.toStart],
                ['En cours', counts.inProgress],
                ['Évaluations remises', counts.submitted],
                ['Échéances dépassées', counts.overdue],
                ['Résultats disponibles', counts.results],
                ['Leçons lues', counts.read],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-lg border p-2">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucun travail ne correspond à ces filtres.
            </p>
          ) : (
            <ul className="space-y-2" aria-label="Travaux attribués">
              {rows.map((row) => (
                <TrackingRow key={row.id} row={row} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function TrackingRow({ row }: { row: Assignment }) {
  const titleId = `tracking-${row.id}`;
  return (
    <li aria-labelledby={titleId} className="space-y-1 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={titleId} className="font-medium">
          <Link
            href={`/administration/routiers/${row.scout.id}`}
            className="underline-offset-4 hover:underline"
          >
            {row.scout.lastName} {row.scout.firstName}
          </Link>
        </h2>
        <Badge variant={ASSIGNMENT_STATE_VARIANT[row.state]}>
          {ASSIGNMENT_STATE_LABELS[row.state]}
        </Badge>
        {!row.scout.hasAccount && <Badge variant="outline">Sans compte · papier</Badge>}
        {row.onTime === false && <Badge variant="outline">Remis hors délai</Badge>}
      </div>
      <p className="text-muted-foreground">
        {row.module.title} · Questionnaire {row.evaluation.code} — {row.evaluation.title} · échéance{' '}
        {shortDeadline(row.dueAt)}
      </p>
      <AssignmentLessons row={row} />
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {row.status === 'ACTIVE' && <ChangeDueDialog row={row} />}
        {row.status === 'ACTIVE' && <CancelDialog row={row} />}
        {row.attempt && (row.state === 'REMIS' || row.state === 'CORRIGE') && (
          <Link href={`/encadrement/corrections/${row.attempt.code}`} className="text-sm underline">
            {row.state === 'CORRIGE' ? 'Voir le résultat' : 'Voir la copie'}
          </Link>
        )}
      </div>
      <AssignmentHistory id={row.id} />
    </li>
  );
}
