import {
  type AssignmentBatchResult,
  type AssignmentState,
  type AssignmentWorkInput,
  deadlineFromCivil,
  groupLessonsIntoWorks,
  isBeforeDeadline,
} from '@tesla/shared';

// Formulaire unique d'attribution (D226) : fiche routier, leçon et module partagent ces règles.

/** Échéance saisie (date civile à Abidjan, heure facultative). */
export interface DeadlineValue {
  date: string;
  time: string;
}

export const EMPTY_DEADLINE: DeadlineValue = { date: '', time: '' };

/** Instant de fermeture, ou l'erreur affichable ; `null` sans date saisie. */
export function resolveDeadline(
  value: DeadlineValue,
  now: Date,
): { dueAt: string | null; error?: string } {
  if (!value.date) return { dueAt: null };
  try {
    const instant = deadlineFromCivil(value.date, value.time || null);
    if (!isBeforeDeadline(instant, now)) {
      return { dueAt: null, error: 'L’échéance doit être dans le futur.' };
    }
    return { dueAt: instant.toISOString() };
  } catch {
    return { dueAt: null, error: 'Date ou heure invalide.' };
  }
}

/** Recherche sans accents ni casse sur le nom, le prénom et le matricule. */
export function matchesSearch(
  scout: { firstName: string; lastName: string; matricule?: string | null },
  search: string,
): boolean {
  const fold = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const needle = fold(search.trim());
  if (!needle) return true;
  // Prénom puis nom, et nom puis prénom : « Kouassi Ama » comme « Ama Kouassi ».
  const haystack = fold(
    `${scout.firstName} ${scout.lastName} | ${scout.lastName} ${scout.firstName} | ${scout.matricule ?? ''}`,
  );
  return haystack.includes(needle);
}

export interface FormDraft {
  /** Leçons de la version publiée (ordre pédagogique par `position`). */
  lessons: readonly { id: string; position: number }[];
  selectedLessonIds: ReadonlySet<string>;
  /** Questionnaire commun, ou un par leçon (`perLesson`). Jamais déduit d'office. */
  perLesson: boolean;
  commonEvaluationId: string;
  lessonEvaluation: Readonly<Record<string, string | undefined>>;
  /** Échéance commune, ou une par travail (questionnaire). */
  perWork: boolean;
  commonDeadline: DeadlineValue;
  workDeadlines: Readonly<Record<string, DeadlineValue | undefined>>;
}

/** Travaux à envoyer et liste des manques à corriger (messages précis, rien d'implicite). */
export function buildWorks(
  draft: FormDraft,
  now: Date,
): { works: AssignmentWorkInput[]; problems: string[]; evaluationIds: string[] } {
  const chosen = draft.lessons.filter((lesson) => draft.selectedLessonIds.has(lesson.id));
  const problems: string[] = [];
  if (chosen.length === 0) problems.push('Cochez au moins une leçon.');
  const choice: Record<string, string | undefined> = {};
  for (const lesson of chosen) {
    choice[lesson.id] = draft.perLesson
      ? draft.lessonEvaluation[lesson.id]
      : draft.commonEvaluationId || undefined;
  }
  const evaluationIds = [...new Set(Object.values(choice).filter((id): id is string => !!id))];
  const deadlineOf = (evaluationId: string) =>
    resolveDeadline(
      draft.perWork && evaluationIds.length > 1
        ? (draft.workDeadlines[evaluationId] ?? EMPTY_DEADLINE)
        : draft.commonDeadline,
      now,
    );
  const { works, missingEvaluation, missingDue } = groupLessonsIntoWorks(
    chosen,
    choice,
    (evaluationId) => deadlineOf(evaluationId).dueAt,
  );
  if (missingEvaluation.length > 0) {
    problems.push(
      draft.perLesson
        ? `Choisissez un questionnaire pour chaque leçon cochée (${missingEvaluation.length} sans questionnaire).`
        : 'Choisissez le questionnaire publié à faire passer.',
    );
  }
  if (missingDue.length > 0) {
    const error = missingDue.map((id) => deadlineOf(id).error).find(Boolean);
    problems.push(error ?? 'Indiquez la date limite de remise.');
  }
  return { works, problems, evaluationIds };
}

/** Synthèse d'un résultat d'attribution groupée (créés, déjà créés par cette demande, bloqués). */
export function summarizeBatch(result: AssignmentBatchResult) {
  const created = result.results.filter((item) => item.outcome === 'CREE');
  const replayed = result.results.filter((item) => item.outcome === 'DEJA_CREE');
  const blocked = result.results.filter((item) => item.outcome === 'BLOQUE');
  return { created, replayed, blocked };
}

/** Filtres du suivi (routier, état) appliqués aux travaux déjà filtrés par module et leçon. */
export function filterAssignments<
  T extends { state: AssignmentState; scout: { firstName: string; lastName: string } },
>(rows: readonly T[], filters: { search: string; state: AssignmentState | '' }): T[] {
  return rows.filter(
    (row) =>
      (!filters.state || row.state === filters.state) && matchesSearch(row.scout, filters.search),
  );
}
