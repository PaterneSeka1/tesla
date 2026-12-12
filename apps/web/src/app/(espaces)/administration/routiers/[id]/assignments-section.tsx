'use client';

import { useQuery } from '@tanstack/react-query';
import { ASSIGNMENT_STATE_LABELS, formatDeadline } from '@tesla/shared';
import Link from 'next/link';
import { useState } from 'react';
import {
  ASSIGNMENT_STATE_VARIANT,
  AssignmentHistory,
  AssignmentLessons,
  CancelDialog,
  ChangeDueDialog,
} from '@/components/assignments/assignment-actions';
import { AssignDialog, type PresetScout } from '@/components/assignments/assign-dialog';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { assignmentsQueryOptions } from '@/lib/api/assignments';

// Travaux attribués (D224, D227) depuis la fiche routier (méthode A) : même formulaire, mêmes
// services et mêmes actions de suivi que depuis « Cours ». Réservé au plein en fonction
// (`assignment.manage`, revérifié par l'API dans chaque transaction).

/** Section de la fiche routier : attribuer, suivre, prolonger ou annuler un travail. */
export function AssignmentsSection({ scout }: { scout: PresetScout }) {
  const [scope, setScope] = useState<'open' | 'all'>('open');
  const query = useQuery(assignmentsQueryOptions({ scoutProfileId: scout.id, status: scope }));
  const rows = query.data?.items ?? [];
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Leçons attribuées</CardTitle>
        <AssignDialog
          title="Attribuer une leçon"
          scout={scout}
          trigger={<Button size="sm">Attribuer une leçon</Button>}
        />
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
                  {row.module.title}
                  <Badge variant={ASSIGNMENT_STATE_VARIANT[row.state]}>
                    {ASSIGNMENT_STATE_LABELS[row.state]}
                  </Badge>
                  {row.onTime === false && <Badge variant="outline">Remis hors délai</Badge>}
                  {row.heldLate && row.status === 'ACTIVE' && (
                    <Badge variant="outline">Copie conservée après l’échéance</Badge>
                  )}
                </p>
                <AssignmentLessons row={row} />
                <p className="text-muted-foreground">
                  Questionnaire {row.evaluation.code} — {row.evaluation.title}
                </p>
                <p>{formatDeadline(row.dueAt)}.</p>
                {row.instructions && <p className="wrap-break-word">Consigne : {row.instructions}</p>}
                {row.cancelReason && <p>Motif d’annulation : {row.cancelReason}</p>}
                {row.attempt && (
                  <p className="text-xs text-muted-foreground">
                    Copie {row.attempt.code}
                    {row.state === 'CORRIGE' || row.state === 'REMIS' ? (
                      <>
                        {' · '}
                        <Link
                          href={`/encadrement/corrections/${row.attempt.code}`}
                          className="underline"
                        >
                          Voir la copie
                        </Link>
                      </>
                    ) : null}
                  </p>
                )}
                {row.status === 'ACTIVE' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <ChangeDueDialog row={row} />
                    <CancelDialog row={row} />
                  </div>
                )}
                <AssignmentHistory id={row.id} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
