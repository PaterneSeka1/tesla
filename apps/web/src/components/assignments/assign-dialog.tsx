'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSIGNMENT_SCOPE_LABELS,
  type AssignmentBatchPreview,
  type AssignmentBatchResult,
  formatDeadline,
} from '@tesla/shared';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FormField } from '@/components/form-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { createAssignmentBatch, previewAssignmentBatch } from '@/lib/api/assignments';
import { editorEvaluationsQueryOptions } from '@/lib/api/evaluations';
import { catalogModuleQueryOptions, catalogQueryOptions } from '@/lib/api/modules';
import { scoutsQueryOptions } from '@/lib/api/scouts';
import {
  buildWorks,
  type DeadlineValue,
  EMPTY_DEADLINE,
  matchesSearch,
  summarizeBatch,
} from '@/lib/learning/assignment-form';
import { DeadlineFields } from './deadline-fields';

// Formulaire unique d'attribution (D227) : fiche routier (A), leçon (B) et module (C) ouvrent ce
// même formulaire, qui appelle le même service. Seuls les contenus publiés sont proposés ; l'API
// revérifie tout (plein en fonction, publication, éligibilité, doublons).

export interface PresetScout {
  id: string;
  firstName: string;
  lastName: string;
  hasAccount: boolean;
}

type Step = 'form' | 'review' | 'done';

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Une erreur est survenue. Réessayez.';

export function AssignDialog({
  trigger,
  title,
  moduleSlug: presetModule,
  lessonIds: presetLessons,
  scout: presetScout,
}: {
  trigger: React.ReactNode;
  title: string;
  /** Module présélectionné (méthodes B et C) ; sinon choisi dans la liste (méthode A). */
  moduleSlug?: string;
  /** Leçons présélectionnées ; absent = toutes les leçons publiées (méthode C). */
  lessonIds?: readonly string[];
  /** Routier présélectionné et fixe (méthode A). */
  scout?: PresetScout;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-2xl">
        {open && (
          <AssignForm
            title={title}
            presetModule={presetModule}
            presetLessons={presetLessons}
            presetScout={presetScout}
            onClose={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignForm({
  title,
  presetModule,
  presetLessons,
  presetScout,
  onClose,
}: {
  title: string;
  presetModule?: string;
  presetLessons?: readonly string[];
  presetScout?: PresetScout;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>('form');
  const [moduleSlug, setModuleSlug] = useState(presetModule ?? '');
  const [selectedLessons, setSelectedLessons] = useState<Set<string> | null>(
    presetLessons ? new Set(presetLessons) : null,
  );
  const [perLesson, setPerLesson] = useState(false);
  const [commonEvaluationId, setCommonEvaluationId] = useState('');
  const [lessonEvaluation, setLessonEvaluation] = useState<Record<string, string>>({});
  const [perWork, setPerWork] = useState(false);
  const [commonDeadline, setCommonDeadline] = useState<DeadlineValue>(EMPTY_DEADLINE);
  const [workDeadlines, setWorkDeadlines] = useState<Record<string, DeadlineValue>>({});
  const [scoutIds, setScoutIds] = useState<Set<string>>(
    new Set(presetScout ? [presetScout.id] : []),
  );
  const [search, setSearch] = useState('');
  const [instructions, setInstructions] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<AssignmentBatchPreview | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [result, setResult] = useState<AssignmentBatchResult | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const modules = useQuery({
    ...catalogQueryOptions({ pageSize: 100 }),
    enabled: !presetModule,
  });
  const moduleDetail = useQuery({
    ...catalogModuleQueryOptions(moduleSlug),
    enabled: !!moduleSlug,
  });
  const evaluations = useQuery(
    editorEvaluationsQueryOptions({ status: 'published', pageSize: 100 }),
  );
  const scouts = useQuery({
    ...scoutsQueryOptions({ status: 'active', kind: 'ROUTIER', pageSize: 100 }),
    enabled: !presetScout,
  });

  const lessons = moduleDetail.data?.lessons ?? [];
  const selected = selectedLessons ?? new Set(lessons.map((lesson) => lesson.id));
  // Questionnaires publiés du module, puis généraux : jamais un autre module, jamais un brouillon.
  const choices = (evaluations.data?.items ?? []).filter(
    (row) => row.published && (!row.module || row.module.slug === moduleSlug),
  );
  const onlyChoice = choices.length === 1 ? choices[0]!.id : '';
  const effectiveCommon = commonEvaluationId || onlyChoice;
  const visibleScouts = (scouts.data?.items ?? []).filter((scout) => matchesSearch(scout, search));

  const draft = {
    lessons,
    selectedLessonIds: selected,
    perLesson,
    commonEvaluationId: effectiveCommon,
    lessonEvaluation,
    perWork,
    commonDeadline,
    workDeadlines,
  };
  const built = buildWorks(draft, new Date());
  const evaluationTitle = (id: string) => {
    const row = choices.find((item) => item.id === id);
    return row ? `${row.code} — ${row.published?.title ?? row.latest.title}` : 'Questionnaire';
  };

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const toggleLesson = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedLessons(next);
  };
  const toggleScout = (id: string) => {
    const next = new Set(scoutIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setScoutIds(next);
  };

  const verify = async () => {
    const issues = [...built.problems];
    if (!moduleSlug) issues.unshift('Choisissez un module publié.');
    if (scoutIds.size === 0) issues.push('Choisissez au moins un routier.');
    setProblems(issues);
    if (issues.length > 0) return;
    setPending(true);
    setFailure(null);
    try {
      const body = {
        moduleSlug,
        scoutProfileIds: [...scoutIds],
        works: built.works,
        ...(instructions.trim() && { instructions: instructions.trim() }),
      };
      setPreview(await previewAssignmentBatch(body));
      // Nouvelle demande à chaque vérification ; la même est réutilisée en cas de nouvel essai.
      setRequestId(crypto.randomUUID());
      setStep('review');
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setPending(false);
    }
  };

  const confirm = async () => {
    if (!preview || !requestId) return;
    setPending(true);
    setFailure(null);
    try {
      const eligible = preview.recipients
        .filter((recipient) => recipient.items.some((item) => item.eligible))
        .map((recipient) => recipient.scout.id);
      const outcome = await createAssignmentBatch({
        requestId,
        moduleSlug,
        scoutProfileIds: eligible,
        works: built.works,
        ...(instructions.trim() && { instructions: instructions.trim() }),
      });
      setResult(outcome);
      setStep('done');
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });
    } catch (error) {
      // Sélections conservées ; un nouvel essai réutilise la même demande (aucun doublon).
      setFailure(errorText(error));
    } finally {
      setPending(false);
    }
  };

  const eligibleCount =
    preview?.recipients.reduce(
      (sum, recipient) => sum + recipient.items.filter((item) => item.eligible).length,
      0,
    ) ?? 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle ref={headingRef} tabIndex={-1} className="focus:outline-none">
          {title}
        </DialogTitle>
        <DialogDescription>
          {step === 'form' &&
            'L’évaluation est accessible dès l’attribution ; la date fixée est une date limite de remise. Aucun acquis ni changement d’étape automatique. Les autres leçons restent libres.'}
          {step === 'review' && 'Vérifiez les travaux et les destinataires avant de confirmer.'}
          {step === 'done' && 'Résultat de l’attribution, routier par routier.'}
        </DialogDescription>
      </DialogHeader>

      {step === 'form' && (
        <div className="space-y-5">
          {!presetModule && (
            <FormField id="assign-module" label="Module publié" required>
              <NativeSelect
                id="assign-module"
                required
                value={moduleSlug}
                onChange={(event) => {
                  setModuleSlug(event.target.value);
                  setSelectedLessons(new Set());
                  setCommonEvaluationId('');
                  setLessonEvaluation({});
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
          )}

          {(moduleDetail.error || evaluations.error || modules.error || scouts.error) && (
            <p role="alert" className="text-sm text-destructive">
              Impossible de charger les modules, questionnaires ou routiers. Fermez puis rouvrez le
              formulaire.
            </p>
          )}

          {moduleSlug && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                Leçons publiées, dans l’ordre du module ({selected.size} sur {lessons.length})
              </legend>
              {moduleDetail.isPending && <p className="text-sm">Chargement des leçons…</p>}
              {lessons.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedLessons(new Set(lessons.map((lesson) => lesson.id)))}
                  >
                    Tout cocher
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedLessons(new Set())}
                  >
                    Tout décocher
                  </Button>
                </div>
              )}
              <ul className="space-y-1">
                {lessons.map((lesson, index) => (
                  <li key={lesson.id} className="space-y-1">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 has-[:checked]:border-tesla-bordeaux">
                      <input
                        type="checkbox"
                        className="size-4 accent-tesla-bordeaux"
                        checked={selected.has(lesson.id)}
                        onChange={() => toggleLesson(lesson.id)}
                      />
                      <span className="text-sm">
                        Leçon {index + 1} — {lesson.title}
                      </span>
                    </label>
                    {perLesson && selected.has(lesson.id) && (
                      <div className="pl-8">
                        <label className="sr-only" htmlFor={`assign-eval-${lesson.id}`}>
                          Questionnaire pour la leçon {index + 1} — {lesson.title}
                        </label>
                        <NativeSelect
                          id={`assign-eval-${lesson.id}`}
                          value={lessonEvaluation[lesson.id] ?? ''}
                          onChange={(event) =>
                            setLessonEvaluation({
                              ...lessonEvaluation,
                              [lesson.id]: event.target.value,
                            })
                          }
                        >
                          <option value="">Choisir un questionnaire</option>
                          {choices.map((row) => (
                            <option key={row.id} value={row.id}>
                              {evaluationTitle(row.id)}
                              {row.module ? '' : ' (général)'}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          {moduleSlug && evaluations.data && choices.length === 0 && (
            <Alert variant="info">
              <AlertDescription>
                Aucun questionnaire publié pour ce module ni de questionnaire général. Rédigez-en un
                par le circuit habituel :{' '}
                <Link href="/encadrement/evaluations/nouvelle" className="underline">
                  nouveau questionnaire
                </Link>
                . Aucun questionnaire n’est créé automatiquement.
              </AlertDescription>
            </Alert>
          )}

          {moduleSlug && choices.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Évaluation demandée</legend>
              {!perLesson && (
                <FormField id="assign-evaluation" label="Questionnaire publié" required>
                  <NativeSelect
                    id="assign-evaluation"
                    required
                    value={effectiveCommon}
                    onChange={(event) => setCommonEvaluationId(event.target.value)}
                  >
                    <option value="">Choisir un questionnaire</option>
                    {choices.map((row) => (
                      <option key={row.id} value={row.id}>
                        {evaluationTitle(row.id)}
                        {row.module ? '' : ' (général)'}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
              )}
              {!perLesson && effectiveCommon && (
                <p className="text-xs text-muted-foreground">
                  {
                    ASSIGNMENT_SCOPE_LABELS[
                      choices.find((row) => row.id === effectiveCommon)?.module
                        ? 'MODULE'
                        : 'GENERAL'
                    ]
                  }
                  .
                </p>
              )}
              {choices.length > 1 && selected.size > 1 && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-tesla-bordeaux"
                    checked={perLesson}
                    onChange={(event) => setPerLesson(event.target.checked)}
                  />
                  Choisir un questionnaire par leçon
                </label>
              )}
              <p className="text-xs text-muted-foreground">
                Les leçons qui partagent un questionnaire forment un seul travail : une copie et une
                échéance de remise.
              </p>
            </fieldset>
          )}

          {!presetScout && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                Routiers destinataires ({scoutIds.size} sélectionné{scoutIds.size > 1 ? 's' : ''})
              </legend>
              <FormField id="assign-search" label="Rechercher un routier">
                <Input
                  id="assign-search"
                  type="search"
                  value={search}
                  placeholder="Nom, prénom ou matricule"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </FormField>
              {scouts.isPending && <p className="text-sm">Chargement des routiers…</p>}
              {visibleScouts.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setScoutIds(new Set([...scoutIds, ...visibleScouts.map((scout) => scout.id)]))
                  }
                >
                  Sélectionner les {visibleScouts.length} routier(s) affiché(s)
                </Button>
              )}
              <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md border p-1">
                {visibleScouts.map((scout) => (
                  <li key={scout.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 py-1.5 hover:bg-muted">
                      <input
                        type="checkbox"
                        className="size-4 accent-tesla-bordeaux"
                        checked={scoutIds.has(scout.id)}
                        onChange={() => toggleScout(scout.id)}
                      />
                      <span className="text-sm">
                        {scout.lastName} {scout.firstName}
                        {scout.matricule && (
                          <span className="text-muted-foreground"> · {scout.matricule}</span>
                        )}
                        {scout.team && (
                          <span className="text-muted-foreground"> · {scout.team.name}</span>
                        )}
                        {!scout.hasAccount && (
                          <span className="text-muted-foreground"> · sans compte (papier)</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
                {scouts.data && visibleScouts.length === 0 && (
                  <li className="p-2 text-sm text-muted-foreground">Aucun routier trouvé.</li>
                )}
              </ul>
            </fieldset>
          )}
          {presetScout && (
            <p className="text-sm">
              Destinataire : {presetScout.firstName} {presetScout.lastName}
              {!presetScout.hasAccount && ' (sans compte : copie sur papier, aucune notification)'}
            </p>
          )}

          {built.evaluationIds.length > 1 && (
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Échéances</legend>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="assign-due-mode"
                  className="accent-tesla-bordeaux"
                  checked={!perWork}
                  onChange={() => setPerWork(false)}
                />
                Une échéance commune
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="assign-due-mode"
                  className="accent-tesla-bordeaux"
                  checked={perWork}
                  onChange={() => setPerWork(true)}
                />
                Une échéance par travail (questionnaire)
              </label>
            </fieldset>
          )}
          {perWork && built.evaluationIds.length > 1 ? (
            built.evaluationIds.map((evaluationId) => (
              <DeadlineFields
                key={evaluationId}
                id={`assign-due-${evaluationId}`}
                legend={`Date limite — ${evaluationTitle(evaluationId)}`}
                value={workDeadlines[evaluationId] ?? EMPTY_DEADLINE}
                onChange={(value) => setWorkDeadlines({ ...workDeadlines, [evaluationId]: value })}
              />
            ))
          ) : (
            <DeadlineFields id="assign-due" value={commonDeadline} onChange={setCommonDeadline} />
          )}

          <FormField id="assign-instructions" label="Consigne (facultative)">
            <Textarea
              id="assign-instructions"
              maxLength={1000}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
            />
          </FormField>

          {(problems.length > 0 || failure) && (
            <div role="alert" className="space-y-1 text-sm text-destructive">
              {problems.map((problem) => (
                <p key={problem}>{problem}</p>
              ))}
              {failure && <p>{failure}</p>}
            </div>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="button" disabled={pending} onClick={() => void verify()}>
              {pending ? 'Vérification…' : 'Vérifier les destinataires'}
            </Button>
          </div>
        </div>
      )}

      {step === 'review' && preview && (
        <div className="space-y-4">
          <section aria-labelledby="assign-works" className="space-y-2">
            <h3 id="assign-works" className="text-sm font-medium">
              {preview.module.title} — {preview.works.length} travail
              {preview.works.length > 1 ? 'x' : ''} par routier
            </h3>
            {preview.works.map((work) => (
              <div key={work.evaluation.id} className="space-y-1 rounded-md border p-3 text-sm">
                <p className="font-medium">
                  Questionnaire {work.evaluation.code} — {work.evaluation.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {ASSIGNMENT_SCOPE_LABELS[work.evaluation.scope]}.
                </p>
                <ol className="list-inside list-decimal">
                  {work.lessons.map((lesson) => (
                    <li key={lesson.id} value={lesson.position + 1}>
                      {lesson.title}
                    </li>
                  ))}
                </ol>
                <p>{formatDeadline(work.dueAt)}.</p>
              </div>
            ))}
            {instructions.trim() && (
              <p className="text-sm wrap-break-word">Consigne : {instructions.trim()}</p>
            )}
          </section>
          <section aria-labelledby="assign-recipients" className="space-y-2">
            <h3 id="assign-recipients" className="text-sm font-medium">
              Destinataires : {eligibleCount} travail(x) à créer
            </h3>
            <ul className="space-y-1 text-sm">
              {preview.recipients.map((recipient) => (
                <li key={recipient.scout.id} className="rounded-md border p-2">
                  <p className="font-medium">
                    {recipient.scout.lastName} {recipient.scout.firstName}
                    {!recipient.scout.hasAccount && (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        · sans compte : copie sur papier, aucune notification
                      </span>
                    )}
                  </p>
                  <ul>
                    {recipient.items.map((item) => (
                      <li key={item.evaluationId} className="flex flex-wrap items-baseline gap-2">
                        <Badge variant={item.eligible ? 'success' : 'destructive'}>
                          {item.eligible ? 'Éligible' : 'Bloqué'}
                        </Badge>
                        {preview.works.length > 1 && (
                          <span>{evaluationTitle(item.evaluationId)}</span>
                        )}
                        {item.reason && <span>{item.reason}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure} Vos choix sont conservés : vous pouvez réessayer sans créer de doublon.
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setStep('form')}>
              Modifier
            </Button>
            <Button
              type="button"
              disabled={pending || eligibleCount === 0}
              onClick={() => void confirm()}
            >
              {pending
                ? 'Attribution…'
                : eligibleCount === 0
                  ? 'Aucun destinataire éligible'
                  : `Confirmer l’attribution (${eligibleCount})`}
            </Button>
          </div>
        </div>
      )}

      {step === 'done' && result && <BatchOutcome result={result} onClose={onClose} />}
    </>
  );
}

function BatchOutcome({ result, onClose }: { result: AssignmentBatchResult; onClose: () => void }) {
  const { created, replayed, blocked } = summarizeBatch(result);
  return (
    <div className="space-y-3 text-sm">
      <p role="status">
        {created.length} travail(x) créé(s)
        {replayed.length > 0 && `, ${replayed.length} déjà créé(s) par cette demande`}
        {blocked.length > 0 && `, ${blocked.length} bloqué(s)`}.
      </p>
      {blocked.length > 0 && (
        <ul className="space-y-1">
          {blocked.map((item) => (
            <li key={`${item.scout.id}-${item.evaluationId}`}>
              {item.scout.lastName} {item.scout.firstName} : {item.reason}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/administration/attributions">Voir le suivi</Link>
        </Button>
        <Button type="button" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </div>
  );
}
