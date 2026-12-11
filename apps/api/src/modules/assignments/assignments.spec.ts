import {
  assignmentState,
  compareAssignments,
  deadlineFromCivil,
  formatDeadline,
  hasPermission,
  isBeforeDeadline,
  shortDeadline,
} from '@tesla/shared';
import { versionForNewAttempt } from './assignment-link.js';

const due = new Date('2026-12-21T00:00:00.000Z');

describe('échéance d’un travail attribué (D224)', () => {
  it('borne exclusive : la dernière milliseconde est admise, l’instant exact est refusé', () => {
    expect(isBeforeDeadline(due, new Date('2026-12-20T23:59:59.999Z'))).toBe(true);
    expect(isBeforeDeadline(due, due)).toBe(false);
    expect(isBeforeDeadline(due, new Date('2026-12-21T00:00:00.001Z'))).toBe(false);
  });

  it('date seule = fin de journée à Abidjan (fermeture le lendemain à 00:00) ; heure explicite sinon', () => {
    expect(deadlineFromCivil('2026-12-20').toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(deadlineFromCivil('2026-12-31').toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(deadlineFromCivil('2026-12-20', '18:30').toISOString()).toBe('2026-12-20T18:30:00.000Z');
    expect(() => deadlineFromCivil('20/12/2026')).toThrow();
    expect(() => deadlineFromCivil('2026-12-20', '25:00')).toThrow();
  });

  it('libellés sans ambiguïté, heure d’Abidjan', () => {
    expect(formatDeadline(due.toISOString())).toBe(
      'À remettre le 20 décembre 2026 au plus tard (fermeture le 21 décembre 2026 à 00:00, heure d’Abidjan)',
    );
    expect(formatDeadline('2026-12-20T18:30:00.000Z')).toBe(
      'À remettre avant le 20 décembre 2026 à 18:30, heure d’Abidjan',
    );
    expect(shortDeadline(due.toISOString())).toBe('20 déc.');
  });

  it('états dérivés : à commencer, en cours, dépassé, remis (même corrigé après l’échéance)', () => {
    const before = new Date('2026-12-19T10:00:00Z');
    const after = new Date('2026-12-22T10:00:00Z');
    const open = { status: 'ACTIVE' as const, dueAt: due.toISOString() };
    expect(assignmentState(open, null, before)).toBe('A_COMMENCER');
    expect(assignmentState(open, 'EN_COURS', before)).toBe('EN_COURS');
    expect(assignmentState(open, 'EN_COURS', after)).toBe('ECHEANCE_DEPASSEE');
    expect(assignmentState(open, null, after)).toBe('ECHEANCE_DEPASSEE');
    const submitted = { status: 'REMISE' as const, dueAt: due.toISOString() };
    expect(assignmentState(submitted, 'A_CORRIGER', after)).toBe('REMIS');
    expect(assignmentState(submitted, 'VALIDEE', after)).toBe('CORRIGE');
    expect(assignmentState({ status: 'ANNULEE', dueAt: due.toISOString() }, null, before)).toBe(
      'ANNULE',
    );
  });

  it('tri : travaux ouverts d’abord, échéance la plus proche d’abord', () => {
    const rows = [
      { status: 'REMISE' as const, dueAt: '2026-12-01T00:00:00.000Z' },
      { status: 'ACTIVE' as const, dueAt: '2026-12-25T00:00:00.000Z' },
      { status: 'ACTIVE' as const, dueAt: '2026-12-21T00:00:00.000Z' },
    ];
    expect([...rows].sort(compareAssignments).map((row) => row.dueAt)).toEqual([
      '2026-12-21T00:00:00.000Z',
      '2026-12-25T00:00:00.000Z',
      '2026-12-01T00:00:00.000Z',
    ]);
  });

  it('nouvelle tentative : version retenue à l’attribution, refus après l’échéance, libre sinon', () => {
    const assignment = { id: 'a', dueAt: due, attemptId: null, evaluationVersionId: 'v-attribuee' };
    expect(versionForNewAttempt(null, 'v-publiee', new Date('2026-12-25T00:00:00Z'))).toBe(
      'v-publiee',
    );
    expect(versionForNewAttempt(assignment, 'v-publiee', new Date('2026-12-20T12:00:00Z'))).toBe(
      'v-attribuee',
    );
    let code: unknown;
    try {
      versionForNewAttempt(assignment, 'v-publiee', due);
    } catch (error) {
      code = (error as { getResponse(): { code: string } }).getResponse().code;
    }
    expect(code).toBe('ASSIGNMENT_DEADLINE_PASSED');
  });
});

describe('permissions des travaux et du médical (D224, D225)', () => {
  const plein = { role: 'ENCADREMENT' as const, leaderFunction: 'PLEIN' as const };
  const adjoint = { role: 'ENCADREMENT' as const, leaderFunction: 'ADJOINT' as const };
  const assistant = { role: 'ENCADREMENT' as const, leaderFunction: 'ASSISTANT' as const };
  const chefSansFonction = { role: 'ENCADREMENT' as const, leaderFunction: null };
  const admin = { role: 'ADMINISTRATEUR' as const, leaderFunction: null };
  const routier = { role: 'ROUTIER' as const, leaderFunction: null };
  const adulte = { role: 'ADULTE' as const, leaderFunction: null };

  it('attribuer et lire les fiches médicales d’autrui : plein en fonction seulement', () => {
    for (const permission of ['assignment.manage', 'medicalRecord.readAny'] as const) {
      expect(hasPermission(plein, permission)).toBe(true);
      for (const other of [adjoint, assistant, chefSansFonction, admin, routier, adulte]) {
        expect(hasPermission(other, permission)).toBe(false);
      }
    }
  });

  it('ses travaux : routier seulement ; sa propre fiche médicale : tout compte', () => {
    expect(hasPermission(routier, 'assignment.own')).toBe(true);
    for (const other of [plein, adjoint, admin, adulte]) {
      expect(hasPermission(other, 'assignment.own')).toBe(false);
    }
    for (const any of [plein, adjoint, admin, routier, adulte]) {
      expect(hasPermission(any, 'medicalRecord.own')).toBe(true);
    }
  });
});
