import { type BankEntry, entryId } from './games';

/**
 * Expédition pédagogique (D207, fiabilisée D223) : parcours guidé d'un module **publié**, construit
 * de façon déterministe à partir de contenus existants (aucun contenu inventé, aucune copie) :
 * 1. chaque halte, lue dans le lecteur habituel (activités rédigées comprises) ;
 * 2. après chaque halte, les exercices dérivés de **son** texte (jamais ceux d'une autre leçon) ;
 * 3. L'Ascension du module si elle est jouable ;
 * 4. une synthèse (objectifs du module) et la fin d'expédition.
 *
 * Identités (D223) : une étape de leçon est identifiée par la clé pédagogique stable `lessonKey`
 * (conservée de version en version), jamais par l'identifiant physique d'une version. Les
 * exercices d'une étape sont **figés à l'entrée** de l'étape (ordre + curseur par identité) : une
 * réussite, un rafraîchissement du journal ou une synchronisation ne réordonnent jamais la séance
 * en cours. Rien n'est verrouillé : chaque étape peut être passée ; « passée » ≠ « réalisée ».
 */
export type ExpeditionStep =
  | {
      id: string;
      kind: 'lesson';
      lessonId: string;
      lessonKey?: string;
      title: string;
      index: number;
      total: number;
    }
  | {
      id: string;
      kind: 'practice';
      lessonId: string;
      title: string;
      entries: BankEntry[];
      /** Tout est déjà maîtrisé : étape facultative. */
      optional: boolean;
    }
  | { id: string; kind: 'ascension'; title: string }
  | { id: string; kind: 'synthesis'; title: string };

export type PracticeExpeditionStep = Extract<ExpeditionStep, { kind: 'practice' }>;

export interface ExpeditionLesson {
  id: string;
  lessonKey?: string;
  title: string;
}

export interface ExpeditionInput {
  lessons: readonly ExpeditionLesson[];
  entries: readonly BankEntry[];
  mastered: ReadonlySet<string>;
  due: ReadonlySet<string>;
  ascension: boolean;
}

/** Identité durable d'une leçon : sa clé pédagogique, sinon (copie ancienne) son identifiant. */
export const lessonIdentity = (lesson: { id: string; lessonKey?: string }) =>
  lesson.lessonKey ?? lesson.id;

export function expeditionSteps({
  lessons,
  entries,
  mastered,
  due,
  ascension,
}: ExpeditionInput): ExpeditionStep[] {
  const steps: ExpeditionStep[] = [];
  for (const [index, lesson] of lessons.entries()) {
    const identity = lessonIdentity(lesson);
    steps.push({
      id: `lesson:${identity}`,
      kind: 'lesson',
      lessonId: lesson.id,
      lessonKey: lesson.lessonKey,
      title: lesson.title,
      index,
      total: lessons.length,
    });
    // Les activités rédigées se jouent dans le lecteur ; ici, celles tirées du texte publié.
    const derived = entries.filter(
      (entry) => entry.lessonId === lesson.id && entry.origin === 'derived',
    );
    if (derived.length === 0) continue;
    // Ordre proposé **à l'entrée** de l'étape : notions à revoir, nouvelles, déjà maîtrisées.
    const rank = (entry: BankEntry) =>
      due.has(entryId(entry)) ? 0 : mastered.has(entryId(entry)) ? 2 : 1;
    const ordered = [...derived].sort((a, b) => rank(a) - rank(b));
    steps.push({
      id: `practice:${identity}`,
      kind: 'practice',
      lessonId: lesson.id,
      title: lesson.title,
      entries: ordered,
      optional: ordered.every((entry) => rank(entry) === 2),
    });
  }
  if (ascension) steps.push({ id: 'ascension', kind: 'ascension', title: 'L’Ascension' });
  if (lessons.length > 0) steps.push({ id: 'synthesis', kind: 'synthesis', title: 'Synthèse' });
  return steps;
}

/** Plan figé de l'étape d'exercices en cours (identités, jamais des positions). */
export interface PracticePlan {
  stepId: string;
  order: string[];
  /** Exercice affiché ; `null` = tous parcourus. */
  current: string | null;
}

export interface ExpeditionData {
  /** Étapes franchies (réalisées **ou** passées), identifiants stables. */
  done: string[];
  /** Sous-ensemble de `done` : étapes passées volontairement, jamais présentées comme réalisées. */
  skipped?: string[];
  /** Ancien curseur numérique (avant D223), ignoré dès qu'un plan est figé. */
  practiceIndex: number;
  /** Version du module au départ : une nouvelle version garde les étapes encore présentes. */
  version: number;
  practice?: PracticePlan;
}

export const expeditionStart = (version: number): ExpeditionData => ({
  done: [],
  skipped: [],
  practiceIndex: 0,
  version,
});

/**
 * Reprise d'une progression enregistrée avant D223 (étapes `lesson:<id physique>`) : traduites en
 * clé stable tant que l'identifiant désigne encore une leçon de la version actuelle. Une étape
 * d'une ancienne version introuvable reste ignorée (aucune progression inventée).
 */
export function migrateExpedition(
  data: ExpeditionData,
  lessons: readonly ExpeditionLesson[],
): ExpeditionData {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lessonIdentity(lesson)]));
  const translate = (stepId: string) => {
    const [kind, ref] = stepId.split(':', 2);
    if ((kind === 'lesson' || kind === 'practice') && ref && byId.has(ref)) {
      return `${kind}:${byId.get(ref)}`;
    }
    return stepId;
  };
  const done = [...new Set(data.done.map(translate))];
  const skipped = [...new Set((data.skipped ?? []).map(translate))];
  const practice = data.practice && { ...data.practice, stepId: translate(data.practice.stepId) };
  const changed =
    done.some((id, index) => id !== data.done[index]) ||
    done.length !== data.done.length ||
    skipped.some((id, index) => id !== (data.skipped ?? [])[index]) ||
    practice?.stepId !== data.practice?.stepId;
  return changed ? { ...data, done, skipped, ...(practice && { practice }) } : data;
}

/**
 * Identifiant d'étape reçu au retour du lecteur ou d'un jeu (`?fait=`) : accepte la forme stable
 * et l'ancienne forme physique `lesson:<id>`.
 */
export function resolveStepId(steps: readonly ExpeditionStep[], ref: string): string | null {
  if (steps.some((step) => step.id === ref)) return ref;
  const [kind, id] = ref.split(':', 2);
  const match = steps.find(
    (step) =>
      step.kind === kind &&
      (step.kind === 'lesson' || step.kind === 'practice') &&
      step.lessonId === id,
  );
  return match?.id ?? null;
}

/** Première étape non franchie (reprise), ou `null` si l'expédition est terminée. */
export function currentStep(
  steps: readonly ExpeditionStep[],
  data: ExpeditionData,
): ExpeditionStep | null {
  return steps.find((step) => !data.done.includes(step.id)) ?? null;
}

/** Étape réalisée : ajoutée une seule fois ; une étape passée puis refaite devient réalisée. */
export function completeStep(data: ExpeditionData, stepId: string): ExpeditionData {
  const skipped = (data.skipped ?? []).filter((id) => id !== stepId);
  const plan = data.practice?.stepId === stepId ? undefined : data.practice;
  if (data.done.includes(stepId) && skipped.length === (data.skipped ?? []).length) {
    return plan === data.practice ? data : { ...data, practice: plan };
  }
  return {
    ...data,
    done: data.done.includes(stepId) ? data.done : [...data.done, stepId],
    skipped,
    practiceIndex: 0,
    practice: plan,
  };
}

/** Étape passée volontairement : franchie pour la reprise, mais signalée comme passée. */
export function skipStep(data: ExpeditionData, stepId: string): ExpeditionData {
  if (data.done.includes(stepId)) return data;
  return {
    ...data,
    done: [...data.done, stepId],
    skipped: [...(data.skipped ?? []), stepId],
    practiceIndex: 0,
    practice: data.practice?.stepId === stepId ? undefined : data.practice,
  };
}

/** Fige l'ordre des exercices à l'entrée de l'étape (sans effet si le plan existe déjà). */
export function startPractice(data: ExpeditionData, step: PracticeExpeditionStep): ExpeditionData {
  if (data.practice?.stepId === step.id) return data;
  const order = step.entries.map(entryId);
  // Reprise d'une séance antérieure à D223 : l'ancien curseur numérique désigne la position.
  const legacy = data.practiceIndex > 0 ? order[data.practiceIndex] : undefined;
  return {
    ...data,
    practiceIndex: 0,
    practice: { stepId: step.id, order, current: legacy ?? order[0] ?? null },
  };
}

/**
 * Exercices de l'étape dans l'ordre figé. Un exercice retiré depuis (nouvelle publication) est
 * écarté et signalé (`removed`) ; un exercice apparu depuis est ajouté à la fin, jamais intercalé.
 */
export function practiceSequence(step: PracticeExpeditionStep, data: ExpeditionData) {
  const available = new Map(step.entries.map((entry) => [entryId(entry), entry]));
  const plan =
    data.practice?.stepId === step.id
      ? data.practice
      : {
          stepId: step.id,
          order: [...available.keys()],
          current: [...available.keys()][0] ?? null,
        };
  const kept = plan.order.filter((id) => available.has(id));
  const added = [...available.keys()].filter((id) => !plan.order.includes(id));
  const entries = [...kept, ...added].map((id) => available.get(id)!);
  const removed = plan.order.length - kept.length;
  // Exercice courant : le même s'il existe encore, sinon le suivant prévu encore disponible.
  let index = -1;
  if (plan.current !== null) {
    const start = plan.order.indexOf(plan.current);
    for (let cursor = Math.max(start, 0); cursor < plan.order.length; cursor++) {
      const found = entries.findIndex((entry) => entryId(entry) === plan.order[cursor]);
      if (found !== -1) {
        index = found;
        break;
      }
    }
    if (index === -1 && added.length > 0) index = kept.length;
  }
  return { entries, index, removed };
}

/** Exercice suivant (par identité) ; à la fin, l'étape est réalisée. */
export function advancePractice(
  data: ExpeditionData,
  step: PracticeExpeditionStep,
): ExpeditionData {
  const planned = startPractice(data, step);
  const { entries, index } = practiceSequence(step, planned);
  const next = index === -1 ? undefined : entries[index + 1];
  if (!next) return completeStep(planned, step.id);
  return { ...planned, practice: { ...planned.practice!, current: entryId(next) } };
}

/** Progression réelle : étapes franchies encore présentes, dont celles passées. */
export function expeditionProgress(steps: readonly ExpeditionStep[], data: ExpeditionData) {
  const ids = new Set(steps.map((step) => step.id));
  const skipped = new Set(data.skipped ?? []);
  const done = data.done.filter((id) => ids.has(id));
  return {
    done: done.length,
    skipped: done.filter((id) => skipped.has(id)).length,
    total: steps.length,
  };
}
