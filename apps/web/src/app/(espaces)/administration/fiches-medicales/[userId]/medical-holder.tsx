'use client';

import { useQuery } from '@tanstack/react-query';
import {
  MEDICAL_FIELD_LABELS,
  MEDICAL_RECORD_SECTIONS,
  type MedicalRecordData,
} from '@tesla/shared';
import { Lock } from 'lucide-react';
import { useParams } from 'next/navigation';
import { BackLink } from '@/components/back-link';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { medicalHolderRecordQueryOptions } from '@/lib/api/medical';
import { formatDate, formatDateTime, fullName } from '@/lib/format';

// Fiche médicale d'un titulaire, en lecture seule (D225). L'API journalise chaque consultation
// (sans contenu) et refuse tout autre profil que le plein en fonction ; aucune modification ici.

function Value({ value }: { value: string }) {
  return value ? (
    <dd className="wrap-break-word whitespace-pre-line">{value}</dd>
  ) : (
    <dd className="text-muted-foreground italic">Non renseigné</dd>
  );
}

function Field({ name, data }: { name: keyof MedicalRecordData; data: MedicalRecordData }) {
  if (name === 'emergencyContacts') {
    return (
      <div className="space-y-1">
        <dt className="text-xs font-medium text-muted-foreground uppercase">
          {MEDICAL_FIELD_LABELS.emergencyContacts}
        </dt>
        {data.emergencyContacts.length === 0 ? (
          <dd className="text-muted-foreground italic">Aucun contact</dd>
        ) : (
          data.emergencyContacts.map((contact, index) => (
            <dd key={index}>
              {contact.name} ({contact.relation}) —{' '}
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="underline">
                {contact.phone}
              </a>
            </dd>
          ))
        )}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-muted-foreground uppercase">
        {MEDICAL_FIELD_LABELS[name]}
      </dt>
      <Value value={data[name]} />
    </div>
  );
}

export function MedicalHolderView() {
  const { userId } = useParams<{ userId: string }>();
  const query = useQuery(medicalHolderRecordQueryOptions(userId));

  return (
    <>
      <BackLink href="/administration/fiches-medicales">Fiches médicales</BackLink>
      {query.isPending && <TableSkeleton rows={6} />}
      {query.error && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight text-tesla-bordeaux">
            Fiche médicale — {fullName(query.data.holder)}
          </h1>
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Lecture seule. Cette consultation est enregistrée. Seul le titulaire modifie sa fiche.
          </p>
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Identité</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-muted-foreground uppercase">
                    Date de naissance
                  </dt>
                  <dd>
                    {query.data.holder.birthDate ? formatDate(query.data.holder.birthDate) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground uppercase">Équipe</dt>
                  <dd>{query.data.holder.team ?? '—'}</dd>
                </div>
                {query.data.holder.matricule && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground uppercase">
                      Matricule
                    </dt>
                    <dd className="font-mono">{query.data.holder.matricule}</dd>
                  </div>
                )}
                {query.data.record && (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground uppercase">
                      Dernière mise à jour
                    </dt>
                    <dd>{formatDateTime(query.data.record.updatedAt)}</dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
          {query.data.record ? (
            MEDICAL_RECORD_SECTIONS.map((section) => (
              <Card key={section.key}>
                <CardHeader>
                  <CardTitle>
                    <h2>{section.title}</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="space-y-3">
                    {section.fields.map((name) => (
                      <Field key={name} name={name} data={query.data.record!.data} />
                    ))}
                  </dl>
                </CardContent>
              </Card>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              Cette personne n’a pas encore renseigné sa fiche médicale.
            </p>
          )}
        </>
      )}
    </>
  );
}
