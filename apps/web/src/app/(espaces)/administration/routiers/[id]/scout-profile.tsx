'use client';

import { useQuery } from '@tanstack/react-query';
import {
  SCOUT_SEX_LABELS,
  STAGE_STATUS_SHORT_LABELS,
  THEORETICAL_STAGE_REASON_LABELS,
} from '@tesla/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Pencil, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useSessionUser } from '@/components/auth/session-gate';
import { userCan } from '@/lib/navigation';
import { adultSexLabel } from '../../adultes/adult-form';
import { PathwaySection } from './pathway-section';
import { BackLink } from '@/components/back-link';
import { QueryError, TableSkeleton } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { scoutQueryOptions } from '@/lib/api/scouts';
import { formatDate, formatDateTime, fullName } from '@/lib/format';
import { PedagogicalFile } from './pedagogical-file';
import { ScoutActions } from './scout-actions';
import { StageSupervisionSection } from './stage-supervision-section';
import { AssignmentsSection } from './assignments-section';

/** Information absente : jamais de valeur fictive (D173). */
function Missing({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground italic">{children}</span>;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="wrap-break-word">{children}</dd>
    </div>
  );
}

export function ScoutProfileView() {
  const { id } = useParams<{ id: string }>();
  const user = useSessionUser();
  const { data: scout, error, isPending, refetch } = useQuery(scoutQueryOptions(id));

  if (isPending) return <TableSkeleton rows={6} />;
  if (error) return <QueryError error={error} onRetry={() => void refetch()} />;

  // Gestion administrative : administrateur ou responsable plein en fonction (vérifié par l'API).
  const isResponsable = userCan(user, 'scout.update');
  // Le dossier pédagogique n'est jamais ouvert à l'administrateur (permissions distinctes).
  const pedagogy = userCan(user, 'progression.read');
  // Règles du calcul et exception de secours : responsable plein en fonction seulement (D176).
  const supervise = userCan(user, 'progression.supervise');
  const reasonLabels = supervise ? THEORETICAL_STAGE_REASON_LABELS : STAGE_STATUS_SHORT_LABELS;
  // Apprenant adulte (D185) : identité, compte et évaluations seulement ; rien de la Route.
  const adult = scout.kind === 'ADULTE';
  const base = adult ? '/administration/adultes' : '/administration/routiers';

  return (
    <>
      <BackLink href={base}>{adult ? 'Adultes' : 'Routiers'}</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-tesla-bordeaux">
            {fullName(scout)}
          </h1>
          <div className="flex flex-wrap gap-2">
            {adult && <Badge variant="secondary">Adulte</Badge>}
            {scout.isActive ? (
              <Badge variant="success">Actif</Badge>
            ) : (
              <Badge variant="outline">Désactivé</Badge>
            )}
          </div>
        </div>
        {isResponsable && (
          // Téléphone : boutons compacts côte à côte (la fiche reste visible sans défiler).
          <div className="flex flex-wrap gap-2 max-sm:[&_[data-slot=button]]:h-10 max-sm:[&_[data-slot=button]]:px-3 max-sm:[&_[data-slot=button]]:text-[0.8125rem]">
            <Button asChild variant="outline">
              <Link href={`${base}/${scout.id}/modifier`}>
                <Pencil aria-hidden />
                Compléter ou corriger
              </Link>
            </Button>
            <ScoutActions scout={scout} />
          </div>
        )}
      </div>

      {/* Anomalie (D181) : un routier actif a toujours une étape ; aucune étape de substitution. */}
      {!adult && scout.isActive && !scout.stage && scout.stageReason !== 'SORTI' && (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden />
          <AlertTitle>Fiche à régulariser : étape actuelle non déterminée</AlertTitle>
          <AlertDescription>
            {scout.stageReason === 'DATE_NAISSANCE_MANQUANTE'
              ? 'La date de naissance manque : elle seule permet de déterminer l’étape.'
              : reasonLabels[scout.stageReason]}
            {isResponsable
              ? ' Complétez ou corrigez la fiche.'
              : ' L’administrateur ou le responsable plein doit régulariser la fiche.'}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Informations</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3">
            <Detail label="Nom">{scout.lastName}</Detail>
            <Detail label="Prénoms">{scout.firstName}</Detail>
            {!adult && (
              <Detail label="Matricule">
                {scout.matricule ? (
                  <span className="font-mono">{scout.matricule}</span>
                ) : (
                  <Missing>Matricule non renseigné</Missing>
                )}
              </Detail>
            )}
            <Detail label="Sexe">
              {scout.sex ? (
                adult ? (
                  adultSexLabel(scout.sex)
                ) : (
                  SCOUT_SEX_LABELS[scout.sex]
                )
              ) : (
                <Missing>Sexe non renseigné</Missing>
              )}
            </Detail>
            {!adult && (
              <>
                <Detail label="Équipe actuelle">
                  {scout.team ? (
                    <Link
                      href={`/administration/equipes/${scout.team.id}`}
                      className="text-tesla-rouge underline-offset-4 hover:underline"
                    >
                      {scout.team.name}
                    </Link>
                  ) : (
                    'Sans équipe'
                  )}
                </Detail>
                <Detail label="Étape actuelle">
                  {scout.stage ? (
                    scout.stage.name
                  ) : (
                    <Missing>
                      Étape non déterminée
                      {/* Le motif « date de naissance manquante » figure déjà sur le champ voisin. */}
                      {scout.stageReason !== 'DATE_NAISSANCE_MANQUANTE' && (
                        <span className="block text-xs">{reasonLabels[scout.stageReason]}</span>
                      )}
                    </Missing>
                  )}
                </Detail>
                <Detail label="Date d’entrée à la Route">
                  {scout.joinedAt ? (
                    formatDate(scout.joinedAt)
                  ) : (
                    <Missing>Date d’entrée non renseignée</Missing>
                  )}
                </Detail>
                <Detail label="Date de naissance">
                  {scout.birthDate ? (
                    formatDate(scout.birthDate)
                  ) : (
                    <Missing>Date de naissance non renseignée</Missing>
                  )}
                </Detail>
              </>
            )}
            <Detail label="Compte">
              {scout.account ? (
                <>
                  {scout.account.email ?? 'Compte rattaché'}
                  {!scout.account.isActive && ' (désactivé)'}
                  <span className="block text-xs text-muted-foreground">
                    {scout.account.status === 'A_ACTIVER'
                      ? 'En attente d’activation'
                      : scout.account.lastLoginAt
                        ? `Dernière connexion : ${formatDateTime(scout.account.lastLoginAt)}`
                        : 'Jamais connecté'}
                  </span>
                </>
              ) : (
                'Aucun compte'
              )}
            </Detail>
            <Detail label="Fiche créée le">{formatDate(scout.createdAt)}</Detail>
          </dl>
        </CardContent>
      </Card>

      {!adult && userCan(user, 'catchUp.read') && <PathwaySection scoutId={scout.id} user={user} />}

      {!adult && supervise && <StageSupervisionSection scoutId={scout.id} />}

      {/* Travaux attribués (D224, D226, méthode A) : responsable plein en fonction, routiers actifs seulement. */}
      {!adult && scout.isActive && userCan(user, 'assignment.manage') && (
        <AssignmentsSection
          scout={{
            id: scout.id,
            firstName: scout.firstName,
            lastName: scout.lastName,
            hasAccount: !!scout.account,
          }}
        />
      )}

      {pedagogy && <PedagogicalFile scoutId={scout.id} evaluationsOnly={adult} />}
    </>
  );
}
