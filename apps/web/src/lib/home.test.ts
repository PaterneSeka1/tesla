import { describe, expect, it } from 'vitest';
import { homeSuggestion, type HomeInput, nextAdventure, resumeLesson } from './home';

const base: HomeInput = {
  catchUp: null,
  lastReading: null,
  recommended: null,
  dueReviews: 0,
  hasPractice: false,
};
const reading = {
  slug: 'histoire',
  moduleTitle: 'Histoire du scoutisme',
  lessonId: 'l3',
  lessonTitle: 'Brownsea',
  position: 3,
  count: 5,
};

describe('accueil : une aventure principale (D199)', () => {
  it('reprend la leçon interrompue en une action', () => {
    const adventure = nextAdventure({ ...base, lastReading: reading });
    expect(adventure).toMatchObject({ kind: 'resume', href: '/modules/histoire/lecons/l3' });
    expect(adventure.detail).toBe('Halte 3 sur 5 · Brownsea');
  });

  it('un rattrapage à échéance passe avant la reprise ; sans alerte, après', () => {
    const catchUp = { active: true, deadline: 'PROCHE' as const, stageName: 'Noviciat' };
    expect(nextAdventure({ ...base, lastReading: reading, catchUp }).kind).toBe('catchup');
    expect(
      nextAdventure({ ...base, lastReading: reading, catchUp: { ...catchUp, deadline: null } })
        .kind,
    ).toBe('resume');
    expect(nextAdventure({ ...base, catchUp: { ...catchUp, deadline: null } }).kind).toBe(
      'catchup',
    );
  });

  it('module recommandé, sinon exploration', () => {
    expect(nextAdventure({ ...base, recommended: { slug: 'loi', title: 'Loi' } }).href).toBe(
      '/modules/loi',
    );
    expect(nextAdventure(base).kind).toBe('explore');
  });

  it('au plus une suggestion, jamais pour remplir', () => {
    expect(homeSuggestion({ ...base, dueReviews: 2, hasPractice: true })?.href).toBe(
      '/defis/revisions',
    );
    expect(homeSuggestion({ ...base, hasPractice: true })?.href).toBe('/defis/express');
    expect(homeSuggestion(base)).toBeNull();
  });
});

describe('accueil : travaux attribués et reprise (D223, D224)', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  const assignment = {
    lessonTitle: 'Le feu de camp',
    moduleTitle: 'Techniques',
    dueAt: '2026-12-12T10:00:00Z',
    dueLabel: '12 déc. à 10:00',
    href: '/modules/techniques/lecons/a1',
  };
  const lessons = [
    { id: 'l1', title: 'Origines' },
    { id: 'l2', title: 'Gilwell' },
    { id: 'l3', title: 'Brownsea' },
    { id: 'l4', title: 'Jamborees' },
  ];

  it('un travail à remettre sous 48 h passe avant tout, même un rattrapage à échéance', () => {
    const catchUp = { active: true, deadline: 'PROCHE' as const, stageName: 'Noviciat' };
    const adventure = nextAdventure({ ...base, assignment, catchUp, lastReading: reading }, now);
    expect(adventure).toMatchObject({ kind: 'assignment', urgent: true, href: assignment.href });
  });

  it('un travail plus lointain passe après le rattrapage à échéance mais avant la reprise', () => {
    const later = { ...assignment, dueAt: '2026-12-20T00:00:00Z' };
    const catchUp = { active: true, deadline: 'PROCHE' as const, stageName: 'Noviciat' };
    expect(nextAdventure({ ...base, assignment: later, catchUp }, now).kind).toBe('catchup');
    const adventure = nextAdventure({ ...base, assignment: later, lastReading: reading }, now);
    expect(adventure).toMatchObject({ kind: 'assignment', urgent: false });
  });

  it('reprend la leçon suivante non lue quand la dernière ouverte est déjà lue', () => {
    const adventure = nextAdventure(
      { ...base, lastReading: reading, moduleLessons: lessons, readLessonIds: ['l3'] },
      now,
    );
    expect(adventure).toMatchObject({
      kind: 'resume',
      href: '/modules/histoire/lecons/l4',
      cta: 'Continuer ma révision',
      detail: 'Halte 4 sur 4 · Jamborees',
    });
  });

  it('revient au début du module puis abandonne la reprise quand tout est lu', () => {
    expect(
      resumeLesson({ lessonId: 'l4', lessonTitle: 'Jamborees' }, lessons, ['l4', 'l3'])?.id,
    ).toBe('l1');
    expect(
      nextAdventure(
        {
          ...base,
          lastReading: reading,
          moduleLessons: lessons,
          readLessonIds: ['l1', 'l2', 'l3', 'l4'],
          recommended: { slug: 'loi', title: 'Loi' },
        },
        now,
      ).kind,
    ).toBe('start');
  });

  it('sans la liste des leçons (hors ligne), reprend la dernière leçon ouverte', () => {
    expect(nextAdventure({ ...base, lastReading: reading, readLessonIds: ['l3'] }, now).href).toBe(
      '/modules/histoire/lecons/l3',
    );
  });
});
