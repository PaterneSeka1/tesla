'use client';

import { useQuery } from '@tanstack/react-query';
import { ASSIGNMENT_SCOPE_LABELS, type CatalogModuleDetail, trackingCounts } from '@tesla/shared';
import Link from 'next/link';
import { useState } from 'react';
import { QueryError } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { assignmentsQueryOptions } from '@/lib/api/assignments';
import { editorEvaluationsQueryOptions } from '@/lib/api/evaluations';
import { formatDuration } from '@/lib/format';
import { AssignDialog } from './assign-dialog';

// « Cours → Module → Leçons → Attribuer » (D227, méthodes B et C), plein en fonction seulement.
// Seule la version publiée s'attribue ; les versions de travail restent consultables depuis
// « Tous les cours ». Le suivi utilise la même liste et les mêmes compteurs que la fiche routier.

const trackingHref = (slug: string, lessonKey?: string) =>
  `/administration/attributions?module=${encodeURIComponent(slug)}${lessonKey ? `&lecon=${lessonKey}` : ''}`;

export function ModuleLessonsPanel({
  module,
  canReview,
}: {
  module: CatalogModuleDetail;
  canReview: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const tracking = useQuery(assignmentsQueryOptions({ moduleSlug: module.slug, status: 'all' }));
  const evaluations = useQuery(
    editorEvaluationsQueryOptions({ status: 'published', pageSize: 100 }),
  );
  const choices = (evaluations.data?.items ?? []).filter(
    (row) => row.published && (!row.module || row.module.slug === module.slug),
  );
  const rows = tracking.data?.items ?? [];
  const ordered = [...module.lessons].sort((a, b) => a.position - b.position);
  const selectedIds = ordered
    .filter((lesson) => selected.has(lesson.id))
    .map((lesson) => lesson.id);
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <CardTitle>Leçons et attributions</CardTitle>
        <div className="flex flex-wrap gap-2">
          <AssignDialog
            title="Attribuer ce module"
            moduleSlug={module.slug}
            trigger={<Button size="sm">Attribuer ce module</Button>}
          />
          <AssignDialog
            title="Attribuer les leçons sélectionnées"
            moduleSlug={module.slug}
            lessonIds={selectedIds}
            trigger={
              <Button size="sm" variant="outline" disabled={selectedIds.length === 0}>
                Attribuer les leçons sélectionnées ({selectedIds.length})
              </Button>
            }
          />
          <Button asChild size="sm" variant="ghost">
            <Link href={trackingHref(module.slug)}>Suivre les attributions</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <section aria-labelledby="module-evaluations" className="space-y-1">
          <h3 id="module-evaluations" className="font-medium">
            Évaluations disponibles
          </h3>
          {evaluations.error && (
            <QueryError error={evaluations.error} onRetry={() => void evaluations.refetch()} />
          )}
          {evaluations.data && choices.length === 0 && (
            <p className="text-muted-foreground">
              Aucun questionnaire publié pour ce module ni de questionnaire général : rien ne peut
              être attribué tant qu’un questionnaire n’est pas publié.
            </p>
          )}
          <ul className="space-y-0.5">
            {choices.map((row) => (
              <li key={row.id}>
                {row.code} — {row.published?.title ?? row.latest.title}{' '}
                <span className="text-muted-foreground">
                  · {ASSIGNMENT_SCOPE_LABELS[row.module ? 'MODULE' : 'GENERAL']}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {tracking.error && (
          <QueryError error={tracking.error} onRetry={() => void tracking.refetch()} />
        )}
        <ol className="space-y-2" aria-label={`Leçons de ${module.title}, dans l’ordre du module`}>
          {ordered.map((lesson, index) => {
            const counts = lesson.lessonKey ? trackingCounts(rows, lesson.lessonKey) : null;
            const label = `Leçon ${index + 1} — ${lesson.title}`;
            return (
              <li key={lesson.id} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-start gap-3">
                  <input
                    id={`select-${lesson.id}`}
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-tesla-bordeaux"
                    checked={selected.has(lesson.id)}
                    onChange={() => toggle(lesson.id)}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <label
                      htmlFor={`select-${lesson.id}`}
                      className="block font-medium wrap-break-word"
                    >
                      {label}
                    </label>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="success">Publiée · v{module.version}</Badge>
                      {lesson.durationMinutes && formatDuration(lesson.durationMinutes)}
                    </p>
                    {counts && counts.scouts > 0 ? (
                      <p className="text-xs">
                        {counts.scouts} routier{counts.scouts > 1 ? 's' : ''} · {counts.toStart} à
                        commencer · {counts.inProgress} en cours · {counts.submitted} remise(s) ·{' '}
                        {counts.overdue} en retard · {counts.results} résultat(s) · {counts.read}{' '}
                        lecture(s)
                      </p>
                    ) : (
                      tracking.data && (
                        <p className="text-xs text-muted-foreground">Aucune attribution.</p>
                      )
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pl-7">
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/modules/${module.slug}/lecons/${lesson.id}`}
                      aria-label={`Consulter — ${label}`}
                    >
                      Consulter
                    </Link>
                  </Button>
                  <AssignDialog
                    title={`Attribuer : ${label}`}
                    moduleSlug={module.slug}
                    lessonIds={[lesson.id]}
                    trigger={
                      <Button size="sm" aria-label={`Attribuer — ${label}`}>
                        Attribuer
                      </Button>
                    }
                  />
                  {counts && counts.scouts > 0 && lesson.lessonKey && (
                    <Button asChild size="sm" variant="ghost">
                      <Link href={trackingHref(module.slug, lesson.lessonKey)}>
                        Voir les routiers concernés
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {canReview && (
          <p className="text-xs text-muted-foreground">
            Seule la version publiée s’attribue. Les versions de travail (brouillons) se consultent
            depuis{' '}
            <Link href="/administration/modules" className="underline">
              Tous les cours
            </Link>
            .
          </p>
        )}
      </CardContent>
    </Card>
  );
}
