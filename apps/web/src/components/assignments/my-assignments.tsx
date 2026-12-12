'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSIGNMENT_STATE_LABELS,
  type Assignment,
  type AssignmentState,
  formatDeadline,
  nextAssignedLesson,
  shortDeadline,
} from '@tesla/shared';
import Link from 'next/link';
import { useState } from 'react';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { myAssignmentsQueryOptions, submitHeldAssignment } from '@/lib/api/assignments';

// « Mes leçons à travailler » (D224) : état, échéance et actions calculés par le serveur.
// L'échéance est appréciée à la réception par le serveur : l'horloge de l'appareil ne compte pas.

const STATE_VARIANT: Record<AssignmentState, 'success' | 'accent' | 'outline' | 'destructive'> = {
  A_COMMENCER: 'accent',
  EN_COURS: 'accent',
  ECHEANCE_DEPASSEE: 'destructive',
  REMIS: 'success',
  CORRIGE: 'success',
  ANNULE: 'outline',
};

/**
 * Prochaine leçon recommandée d'un travail (D226) : la première non lue, dans l'ordre pédagogique,
 * parmi celles encore publiées. Aucun verrou : toutes les leçons restent ouvertes.
 */
export function assignmentNextLesson(row: Assignment) {
  return nextAssignedLesson(row.lessons.filter((lesson) => lesson.currentId));
}

const lessonHref = (row: Assignment, lesson: { currentId: string | null }) =>
  lesson.currentId ? `/modules/${row.module.slug}/lecons/${lesson.currentId}` : null;

/**
 * « Continuer ma révision » : la prochaine leçon non lue ; toutes lues, l'évaluation si elle reste à
 * remettre ; sinon la première leçon (relecture libre).
 */
export function assignmentLessonHref(row: Assignment): string | null {
  const next = assignmentNextLesson(row);
  if (next) return lessonHref(row, next);
  if (row.status === 'ACTIVE' && row.state !== 'ECHEANCE_DEPASSEE' && !row.heldLate) {
    return `/evaluations/${row.evaluation.id}`;
  }
  const first = row.lessons.find((lesson) => lesson.currentId);
  return first ? lessonHref(row, first) : null;
}

function HeldCopy({ row }: { row: Assignment }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const send = async () => {
    setState('sending');
    setMessage(null);
    try {
      await submitHeldAssignment(row.id);
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['evaluations'] });
      setState('idle');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Envoi impossible.');
    }
  };
  return (
    <div className="space-y-1">
      <p className="text-sm">
        Vos réponses ont été conservées après l’échéance. L’échéance a été prolongée : vous pouvez
        maintenant remettre votre copie.
      </p>
      <Button size="sm" disabled={state === 'sending'} onClick={() => void send()}>
        {state === 'sending' ? 'Envoi…' : 'Remettre ma copie'}
      </Button>
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}

function AssignmentItem({ row, compact }: { row: Assignment; compact: boolean }) {
  const continueHref = assignmentLessonHref(row);
  const next = assignmentNextLesson(row);
  const missing = row.lessons.some((lesson) => !lesson.currentId);
  const open = row.status === 'ACTIVE';
  const overdue = row.state === 'ECHEANCE_DEPASSEE';
  const canPass = open && !overdue && !row.heldLate;
  const titleId = `assignment-${row.id}`;
  return (
    <li aria-labelledby={titleId} className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={titleId} className="font-medium">
          {row.lessons.length > 1
            ? `${row.lessons.length} leçons · ${row.evaluation.title}`
            : row.lesson.title}
        </h3>
        <Badge variant={STATE_VARIANT[row.state]}>{ASSIGNMENT_STATE_LABELS[row.state]}</Badge>
        {row.onTime === false && <Badge variant="outline">Remis après l’échéance</Badge>}
      </div>
      <p className="text-sm text-muted-foreground">
        {row.module.title} · Évaluation : {row.evaluation.title}
      </p>
      {!compact && (
        <ol className="space-y-1" aria-label="Leçons attribuées, dans l’ordre du module">
          {row.lessons.map((lesson) => {
            const href = lessonHref(row, lesson);
            const recommended = next?.lessonKey === lesson.lessonKey;
            return (
              <li key={lesson.lessonKey} className="flex flex-wrap items-center gap-2 text-sm">
                {href ? (
                  <Link href={href} className="underline-offset-4 hover:underline">
                    Leçon {lesson.position + 1} — {lesson.title}
                  </Link>
                ) : (
                  <span>
                    Leçon {lesson.position + 1} — {lesson.title}
                  </span>
                )}
                {lesson.read === true && <Badge variant="success">Lue</Badge>}
                {recommended && <Badge variant="accent">Prochaine leçon conseillée</Badge>}
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-sm">
        {compact ? `Échéance : ${shortDeadline(row.dueAt)}` : `${formatDeadline(row.dueAt)}.`}
      </p>
      {!compact && row.instructions && (
        <p className="text-sm break-words">Consigne : {row.instructions}</p>
      )}
      {!compact && row.lesson.newerVersion && (
        <p className="text-xs text-muted-foreground">
          Le cours a été mis à jour depuis l’attribution : vous étudiez sa version actuelle.
        </p>
      )}
      {!compact && missing && (
        <p className="text-xs text-muted-foreground">
          Une leçon attribuée n’existe plus dans la version publiée du cours ; adressez-vous au
          responsable.
        </p>
      )}
      {!compact && open && overdue && !row.heldLate && (
        <p className="text-sm">
          L’échéance est dépassée : le questionnaire n’accepte plus de remise. La leçon reste
          lisible ; seul le responsable peut prolonger l’échéance.
        </p>
      )}
      {!compact && open && overdue && row.heldLate && (
        <p className="text-sm">
          Votre copie, envoyée après l’échéance, est conservée sur le serveur. Elle pourra être
          remise si le responsable prolonge l’échéance.
        </p>
      )}
      {!compact && open && !overdue && row.heldLate && <HeldCopy row={row} />}
      {!compact && open && !overdue && (
        <p className="text-xs text-muted-foreground">
          Hors connexion, synchronisez votre copie avant l’échéance : c’est l’heure de réception par
          le serveur qui compte.
        </p>
      )}
      {!row.scout.hasAccount && <p className="text-xs text-muted-foreground">Copie sur papier.</p>}
      <div className="flex flex-wrap gap-2">
        {continueHref && (
          <Button asChild size="sm" variant="outline">
            <Link href={continueHref}>Continuer ma révision</Link>
          </Button>
        )}
        {!compact && (
          <Button asChild size="sm" variant="ghost">
            <Link href={`/defis?module=${encodeURIComponent(row.module.slug)}`}>
              Exercices du module
            </Link>
          </Button>
        )}
        {canPass && (
          <Button asChild size="sm">
            <Link href={`/evaluations/${row.evaluation.id}`}>
              {row.state === 'EN_COURS' ? 'Reprendre l’évaluation' : 'Passer l’évaluation'}
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * Liste des travaux du routier connecté, échéance la plus proche d'abord (ordre du serveur).
 * `compact` : bloc d'accueil limité aux travaux en cours.
 */
export function MyAssignments({ compact = false }: { compact?: boolean }) {
  const query = useQuery(myAssignmentsQueryOptions);
  if (query.isPending) return <TableSkeleton rows={compact ? 1 : 3} />;
  if (query.error) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const { linked, items } = query.data;
  if (!linked) {
    return compact ? null : (
      <p className="text-sm text-muted-foreground">
        Votre compte n’est pas encore rattaché à votre fiche routier : aucun travail ne peut vous
        être attribué pour l’instant. Le responsable ou l’administrateur peut faire ce rattachement.
      </p>
    );
  }
  const shown = compact ? items.filter((row) => row.status === 'ACTIVE') : items;
  if (shown.length === 0) {
    return compact ? null : (
      <p className="text-sm text-muted-foreground">Aucune leçon ne vous a été attribuée.</p>
    );
  }
  if (compact) {
    return (
      <ul className="space-y-3">
        {shown.map((row) => (
          <AssignmentItem key={row.id} row={row} compact />
        ))}
      </ul>
    );
  }
  // Regroupement par module (D226), modules dans l'ordre de leur échéance la plus proche.
  const groups = new Map<string, Assignment[]>();
  for (const row of shown)
    groups.set(row.module.slug, [...(groups.get(row.module.slug) ?? []), row]);
  return (
    <div className="space-y-6">
      {[...groups.values()].map((rows) => {
        const group = rows[0]!.module;
        const lessonCount = new Set(
          rows
            .filter((row) => row.status === 'ACTIVE')
            .flatMap((row) => row.lessons.map((l) => l.lessonKey)),
        ).size;
        return (
          <section
            key={group.slug}
            aria-labelledby={`module-${group.slug}`}
            className="space-y-2"
          >
            <h2 id={`module-${group.slug}`} className="text-lg font-semibold">
              {group.title}
              {lessonCount > 0 && (
                <span className="text-sm font-normal text-muted-foreground">
                  {' '}
                  — {lessonCount} leçon{lessonCount > 1 ? 's' : ''} à travailler
                </span>
              )}
            </h2>
            <ul className="space-y-3">
              {rows.map((row) => (
                <AssignmentItem key={row.id} row={row} compact={false} />
              ))}
            </ul>
          </section>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Toutes les leçons publiées restent librement consultables depuis la bibliothèque.
      </p>
    </div>
  );
}
