'use client';

import { useQuery } from '@tanstack/react-query';
import {
  MEDICAL_DIRECTORY_FILTERS,
  MEDICAL_DIRECTORY_STATUS_LABELS,
  type MedicalDirectoryFilter,
} from '@tesla/shared';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';
import { FormField } from '@/components/form-field';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { medicalDirectoryQueryOptions } from '@/lib/api/medical';
import { formatDateTime, fullName } from '@/lib/format';

// Annuaire médical (D225) : identité et état de la fiche seulement, jamais un détail de santé.

const FILTER_LABELS: Record<MedicalDirectoryFilter, string> = {
  TOUS: 'Tous',
  ROUTIERS: 'Routiers',
  CHEFS: 'Chefs',
};

export function MedicalDirectoryView() {
  const [filter, setFilter] = useState<MedicalDirectoryFilter>('TOUS');
  const [search, setSearch] = useState('');
  const deferred = useDeferredValue(search.trim());
  const query = useQuery(medicalDirectoryQueryOptions({ filter, search: deferred || undefined }));
  const rows = query.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:w-72">
          <FormField id="medical-search" label="Rechercher (nom ou matricule)">
            <Input
              id="medical-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </FormField>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Population affichée">
          {MEDICAL_DIRECTORY_FILTERS.map((value) => (
            <Button
              key={value}
              size="sm"
              variant={filter === value ? 'secondary' : 'ghost'}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {FILTER_LABELS[value]}
            </Button>
          ))}
        </div>
      </div>

      {query.isPending && <TableSkeleton rows={6} />}
      {query.error && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucune personne ne correspond.</p>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Fiches médicales : {rows.length} personne{rows.length > 1 ? 's' : ''}
            </caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Nom
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Équipe ou fonction
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Fiche
                </th>
                <th scope="col" className="py-2 font-medium">
                  Mise à jour
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.kind}-${row.userId ?? row.scoutProfileId}`} className="border-t">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {row.userId && row.status === 'RENSEIGNEE' ? (
                      <Link
                        href={`/administration/fiches-medicales/${row.userId}`}
                        className="text-tesla-rouge underline-offset-4 hover:underline"
                      >
                        {fullName(row)}
                      </Link>
                    ) : (
                      fullName(row)
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {row.kind === 'CHEF' ? 'Chef' : 'Routier'}
                      {row.matricule && ` · ${row.matricule}`}
                    </span>
                  </th>
                  <td className="py-2 pr-3">{row.leaderFunction ?? row.team ?? '—'}</td>
                  <td className="py-2 pr-3">
                    <Badge variant={row.status === 'RENSEIGNEE' ? 'success' : 'outline'}>
                      {MEDICAL_DIRECTORY_STATUS_LABELS[row.status]}
                    </Badge>
                  </td>
                  <td className="py-2">{row.updatedAt ? formatDateTime(row.updatedAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
