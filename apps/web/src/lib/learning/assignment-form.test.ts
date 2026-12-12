import { describe, expect, it } from 'vitest';
import {
  buildWorks,
  filterAssignments,
  type FormDraft,
  matchesSearch,
  resolveDeadline,
} from './assignment-form';

const now = new Date('2026-12-12T10:00:00.000Z');
const lessons = [
  { id: 'l3', position: 2 },
  { id: 'l1', position: 0 },
  { id: 'l2', position: 1 },
];
const draft = (patch: Partial<FormDraft> = {}): FormDraft => ({
  lessons,
  selectedLessonIds: new Set(['l1', 'l2', 'l3']),
  perLesson: false,
  commonEvaluationId: 'q1',
  lessonEvaluation: {},
  perWork: false,
  commonDeadline: { date: '2026-12-20', time: '' },
  workDeadlines: {},
  ...patch,
});

describe('formulaire d’attribution (D226)', () => {
  it('échéance : fin de journée à Abidjan, refus du passé et des saisies invalides', () => {
    expect(resolveDeadline({ date: '2026-12-20', time: '' }, now).dueAt).toBe(
      '2026-12-21T00:00:00.000Z',
    );
    expect(resolveDeadline({ date: '2026-12-12', time: '09:00' }, now).error).toBe(
      'L’échéance doit être dans le futur.',
    );
    expect(resolveDeadline({ date: '', time: '' }, now)).toEqual({ dueAt: null });
  });

  it('module complet : un travail, leçons dans l’ordre pédagogique', () => {
    const { works, problems } = buildWorks(draft(), now);
    expect(problems).toEqual([]);
    expect(works).toEqual([
      { evaluationId: 'q1', lessonIds: ['l1', 'l2', 'l3'], dueAt: '2026-12-21T00:00:00.000Z' },
    ]);
  });

  it('sélection partielle et questionnaires par leçon : échéance par travail', () => {
    const { works, problems } = buildWorks(
      draft({
        selectedLessonIds: new Set(['l1', 'l3']),
        perLesson: true,
        lessonEvaluation: { l1: 'q1', l3: 'q2' },
        perWork: true,
        workDeadlines: {
          q1: { date: '2026-12-15', time: '' },
          q2: { date: '2026-12-22', time: '18:00' },
        },
      }),
      now,
    );
    expect(problems).toEqual([]);
    expect(works).toEqual([
      { evaluationId: 'q1', lessonIds: ['l1'], dueAt: '2026-12-16T00:00:00.000Z' },
      { evaluationId: 'q2', lessonIds: ['l3'], dueAt: '2026-12-22T18:00:00.000Z' },
    ]);
  });

  it('manques signalés précisément, sans rattachement d’office', () => {
    expect(buildWorks(draft({ selectedLessonIds: new Set() }), now).problems).toContain(
      'Cochez au moins une leçon.',
    );
    expect(buildWorks(draft({ commonEvaluationId: '' }), now).problems).toContain(
      'Choisissez le questionnaire publié à faire passer.',
    );
    const perLesson = buildWorks(draft({ perLesson: true, lessonEvaluation: { l1: 'q1' } }), now);
    expect(perLesson.works).toEqual([
      { evaluationId: 'q1', lessonIds: ['l1'], dueAt: '2026-12-21T00:00:00.000Z' },
    ]);
    expect(perLesson.problems[0]).toMatch(/2 sans questionnaire/);
    expect(
      buildWorks(draft({ commonDeadline: { date: '2026-12-01', time: '' } }), now).problems,
    ).toContain('L’échéance doit être dans le futur.');
  });

  it('recherche des routiers sans accents, dans les deux ordres, par matricule', () => {
    const scout = { firstName: 'Aïcha', lastName: 'Koné', matricule: 'RT-042' };
    expect(matchesSearch(scout, 'aicha kone')).toBe(true);
    expect(matchesSearch(scout, 'Koné Aïcha')).toBe(true);
    expect(matchesSearch(scout, 'rt-042')).toBe(true);
    expect(matchesSearch(scout, 'Yao')).toBe(false);
    expect(matchesSearch(scout, '  ')).toBe(true);
  });

  it('filtres du suivi : état et routier', () => {
    const rows = [
      { id: 1, state: 'EN_COURS' as const, scout: { firstName: 'Ama', lastName: 'Kouassi' } },
      {
        id: 2,
        state: 'ECHEANCE_DEPASSEE' as const,
        scout: { firstName: 'Yao', lastName: 'Konan' },
      },
    ];
    expect(filterAssignments(rows, { search: '', state: '' }).map((row) => row.id)).toEqual([1, 2]);
    expect(
      filterAssignments(rows, { search: '', state: 'ECHEANCE_DEPASSEE' }).map((row) => row.id),
    ).toEqual([2]);
    expect(filterAssignments(rows, { search: 'kouassi', state: '' }).map((row) => row.id)).toEqual([
      1,
    ]);
  });
});
