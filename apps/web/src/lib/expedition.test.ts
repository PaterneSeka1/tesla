import { type PracticeActivity } from '@tesla/shared';
import { describe, expect, it } from 'vitest';
import {
  advancePractice,
  completeStep,
  currentStep,
  expeditionProgress,
  expeditionStart,
  expeditionSteps,
  migrateExpedition,
  type PracticeExpeditionStep,
  practiceSequence,
  resolveStepId,
  skipStep,
  startPractice,
} from './expedition';
import { type BankEntry } from './games';

const activity: PracticeActivity = {
  kind: 'order',
  id: 'ordre-fictif',
  steps: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
};
const entry = (key: string, lessonId: string, origin: BankEntry['origin']): BankEntry => ({
  origin,
  moduleSlug: 'module-fictif',
  moduleTitle: 'Module fictif',
  key,
  fingerprint: `f-${key}`,
  lessonId,
  lessonTitle: `Leçon ${lessonId}`,
  activity: { ...activity, id: key },
});
const lessons = [
  { id: 'l1', title: 'Halte une' },
  { id: 'l2', title: 'Halte deux' },
];

describe('expéditions (D207)', () => {
  it('haltes, exercices dérivés de chaque halte, Ascension, synthèse : rien d’inventé', () => {
    const steps = expeditionSteps({
      lessons,
      entries: [entry('d-1', 'l1', 'derived'), entry('a-1', 'l1', 'authored')],
      mastered: new Set(),
      due: new Set(),
      ascension: true,
    });
    expect(steps.map((step) => step.id)).toEqual([
      'lesson:l1',
      'practice:l1',
      'lesson:l2',
      'ascension',
      'synthesis',
    ]);
    // Les activités rédigées restent dans le lecteur, jamais dupliquées ici.
    const practice = steps[1]!;
    expect(practice.kind === 'practice' && practice.entries.map((e) => e.key)).toEqual(['d-1']);
  });

  it('adaptation : notions à revoir d’abord, étape facultative si tout est maîtrisé', () => {
    const entries = [
      entry('d-1', 'l1', 'derived'),
      entry('d-2', 'l1', 'derived'),
      entry('d-3', 'l2', 'derived'),
    ];
    const steps = expeditionSteps({
      lessons,
      entries,
      mastered: new Set(['module-fictif:d-1', 'module-fictif:d-3']),
      due: new Set(['module-fictif:d-2']),
      ascension: false,
    });
    const first = steps.find((step) => step.id === 'practice:l1')!;
    const second = steps.find((step) => step.id === 'practice:l2')!;
    expect(first.kind === 'practice' && first.entries.map((e) => e.key)).toEqual(['d-2', 'd-1']);
    expect(first.kind === 'practice' && first.optional).toBe(false);
    expect(second.kind === 'practice' && second.optional).toBe(true);
    expect(steps.some((step) => step.kind === 'ascension')).toBe(false);
  });

  it('reprise : première étape non franchie ; une étape n’est comptée qu’une fois', () => {
    const steps = expeditionSteps({
      lessons,
      entries: [],
      mastered: new Set(),
      due: new Set(),
      ascension: false,
    });
    let data = expeditionStart(1);
    expect(currentStep(steps, data)?.id).toBe('lesson:l1');
    data = completeStep(completeStep(data, 'lesson:l1'), 'lesson:l1');
    expect(data.done).toEqual(['lesson:l1']);
    expect(currentStep(steps, data)?.id).toBe('lesson:l2');
    // Étape d'une ancienne version disparue : ignorée dans la progression.
    data = completeStep(data, 'lesson:ancienne');
    expect(expeditionProgress(steps, data)).toEqual({ done: 1, skipped: 0, total: 3 });
    data = completeStep(completeStep(data, 'lesson:l2'), 'synthesis');
    expect(currentStep(steps, data)).toBeNull();
  });

  it('séance figée (D223) : la réussite de A ne réordonne pas [A, B], ni saut ni répétition', () => {
    const entries = [entry('d-a', 'l1', 'derived'), entry('d-b', 'l1', 'derived')];
    const build = (mastered: string[], due: string[]) =>
      expeditionSteps({
        lessons: [lessons[0]!],
        entries,
        mastered: new Set(mastered),
        due: new Set(due),
        ascension: false,
      }).find((step) => step.kind === 'practice') as PracticeExpeditionStep;
    // Entrée : A est à revoir → ordre [A, B], figé.
    let data = startPractice(expeditionStart(1), build([], ['module-fictif:d-a']));
    expect(
      practiceSequence(build([], ['module-fictif:d-a']), data).entries.map((e) => e.key),
    ).toEqual(['d-a', 'd-b']);
    // A réussie : le journal change, l'ordre recalculé serait [B, A].
    const after = build(['module-fictif:d-a'], []);
    expect(after.entries.map((e) => e.key)).toEqual(['d-b', 'd-a']);
    // La séance garde [A, B] et l'exercice courant reste A, puis passe à B, puis se termine.
    let sequence = practiceSequence(after, data);
    expect(sequence.entries.map((e) => e.key)).toEqual(['d-a', 'd-b']);
    expect(sequence.entries[sequence.index]?.key).toBe('d-a');
    data = advancePractice(data, after);
    sequence = practiceSequence(after, data);
    expect(sequence.entries[sequence.index]?.key).toBe('d-b');
    data = advancePractice(data, after);
    expect(data.done).toEqual(['practice:l1']);
    expect(data.skipped).toEqual([]);
  });

  it('republication : étapes identifiées par lessonKey, reprise conservée malgré de nouveaux ids', () => {
    const v1 = [{ id: 'physique-v1', lessonKey: 'cle-1', title: 'Halte une' }];
    const v2 = [{ id: 'physique-v2', lessonKey: 'cle-1', title: 'Halte une (renommée)' }];
    const stepsV1 = expeditionSteps({
      lessons: v1,
      entries: [],
      mastered: new Set(),
      due: new Set(),
      ascension: false,
    });
    const stepsV2 = expeditionSteps({
      lessons: v2,
      entries: [],
      mastered: new Set(),
      due: new Set(),
      ascension: false,
    });
    // Le lecteur renvoie l'ancienne forme physique : traduite vers l'identité stable.
    const stepId = resolveStepId(stepsV1, 'lesson:physique-v1');
    expect(stepId).toBe('lesson:cle-1');
    const data = completeStep(expeditionStart(1), stepId!);
    expect(currentStep(stepsV2, data)?.id).toBe('synthesis');
    expect(expeditionProgress(stepsV2, data).done).toBe(1);
  });

  it('migration des progressions antérieures (ids physiques encore publiés)', () => {
    const current = [{ id: 'l1', lessonKey: 'cle-1', title: 'Halte une' }];
    const legacy = { ...expeditionStart(1), done: ['lesson:l1', 'practice:l1', 'synthesis'] };
    expect(migrateExpedition(legacy, current).done).toEqual([
      'lesson:cle-1',
      'practice:cle-1',
      'synthesis',
    ]);
    const already = migrateExpedition(legacy, current);
    expect(migrateExpedition(already, current)).toBe(already);
  });

  it('passer ≠ réaliser : une étape passée est comptée à part, puis réalisée si refaite', () => {
    const steps = expeditionSteps({
      lessons,
      entries: [],
      mastered: new Set(),
      due: new Set(),
      ascension: false,
    });
    let data = skipStep(expeditionStart(1), 'lesson:l1');
    expect(expeditionProgress(steps, data)).toEqual({ done: 1, skipped: 1, total: 3 });
    expect(currentStep(steps, data)?.id).toBe('lesson:l2');
    data = completeStep(data, 'lesson:l1');
    expect(expeditionProgress(steps, data)).toEqual({ done: 1, skipped: 0, total: 3 });
  });

  it('exercice retiré par une nouvelle publication : signalé et sauté, nouvel exercice ajouté à la fin', () => {
    const make = (keys: string[]) =>
      expeditionSteps({
        lessons: [lessons[0]!],
        entries: keys.map((key) => entry(key, 'l1', 'derived')),
        mastered: new Set(),
        due: new Set(),
        ascension: false,
      }).find((step) => step.kind === 'practice') as PracticeExpeditionStep;
    let data = startPractice(expeditionStart(1), make(['d-a', 'd-b', 'd-c']));
    data = advancePractice(data, make(['d-a', 'd-b', 'd-c'])); // courant : B
    const republished = make(['d-a', 'd-c', 'd-n']);
    const sequence = practiceSequence(republished, data);
    expect(sequence.removed).toBe(1);
    expect(sequence.entries.map((e) => e.key)).toEqual(['d-a', 'd-c', 'd-n']);
    expect(sequence.entries[sequence.index]?.key).toBe('d-c');
  });
});
