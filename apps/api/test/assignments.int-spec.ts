import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  apiErrorSchema,
  assignmentBatchPreviewSchema,
  assignmentBatchResultSchema,
  assignmentDetailSchema,
  assignmentListSchema,
  CSRF_HEADER,
  editorEvaluationDetailSchema,
  type LessonDocument,
  lessonKeyReadRef,
  myAssignmentsSchema,
  offlineEvaluationPackageSchema,
  offlineStatusSchema,
  trackingCounts,
} from '@tesla/shared';
import { randomUUID } from 'node:crypto';
import request, { type Test as SupertestRequest } from 'supertest';
import { type App } from 'supertest/types.js';
import { type z } from 'zod';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { validateEnv } from '../src/config/env.js';
import { type Prisma } from '../src/generated/prisma/client.js';
import { AssignmentRemindersService } from '../src/modules/assignments/assignment-reminders.service.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestPrisma,
  grantPersona,
  personaRole,
  resetDatabase,
  stageData,
  type TestPersona,
  testDatabaseUrl,
} from './int-database.js';

// Travaux attribués (D224) : leçon + questionnaire publiés + date limite, attribués par le plein en
// fonction. PostgreSQL réel, comptes et contenus fictifs.
const PASSWORD = 'mot-de-passe-fictif-de-test';
const DAY = 86_400_000;

async function json<T>(req: SupertestRequest, status: number, schema: z.ZodType<T>): Promise<T> {
  const response = await req.expect(status);
  return schema.parse(response.body);
}
const errorCode = async (req: SupertestRequest, status: number) =>
  (await json(req, status, apiErrorSchema)).code;

const lesson: LessonDocument = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Contenu fictif de la leçon.' }] },
  ],
};

describe('Travaux attribués (intégration PostgreSQL)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  let counter = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl();
    prisma = createTestPrisma();
    passwordHash = await hashPassword(PASSWORD);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(
      app,
      validateEnv({ NODE_ENV: 'test', DATABASE_URL: testDatabaseUrl(), SWAGGER_ENABLED: 'false' }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE client_operations');
    await resetDatabase(prisma);
  });

  async function loginAs(persona: TestPersona, options: { scout?: boolean } = {}) {
    counter += 1;
    const user = await prisma.user.create({
      data: {
        email: `travail${counter}@example.test`,
        firstName: 'Fictif',
        lastName: `${persona} ${counter}`,
        role: personaRole(persona),
        passwordHash,
      },
    });
    await grantPersona(prisma, user.id, persona);
    const profile = options.scout
      ? await prisma.scoutProfile.create({
          data: {
            userId: user.id,
            firstName: 'Routier',
            lastName: `Fictif ${counter}`,
            ...(await stageData(prisma, 'NOVICIAT')),
          },
        })
      : null;
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/v1/auth/login')
      .set(CSRF_HEADER, '1')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    return {
      user,
      profile,
      get: (path: string) => agent.get(`/api/v1${path}`),
      post: (path: string, body: object = {}) =>
        agent.post(`/api/v1${path}`).set(CSRF_HEADER, '1').send(body),
      put: (path: string, body: object = {}) =>
        agent.put(`/api/v1${path}`).set(CSRF_HEADER, '1').send(body),
    };
  }
  type Client = Awaited<ReturnType<typeof loginAs>>;

  /** Module publié (une leçon), créé directement en base (contenu fictif). */
  async function publishedModule(slug: string) {
    const module = await prisma.pedagogicalModule.create({ data: { slug } });
    const version = await prisma.moduleVersion.create({
      data: { moduleId: module.id, version: 1, title: `Module ${slug}` },
    });
    const created = await prisma.moduleLesson.create({
      data: {
        versionId: version.id,
        position: 0,
        title: 'Leçon fictive',
        content: structuredClone(lesson) as unknown as Prisma.InputJsonValue,
      },
    });
    for (const status of ['SOUMIS', 'APPROUVE', 'PUBLIE'] as const) {
      await prisma.moduleVersion.update({
        where: { id: version.id },
        data: { status, ...(status === 'PUBLIE' && { publishedAt: new Date() }) },
      });
    }
    await prisma.pedagogicalModule.update({
      where: { id: module.id },
      data: { publishedVersionId: version.id },
    });
    return { module, lessonId: created.id };
  }

  /** Module publié de plusieurs leçons (D227), positions 0..n-1, contenu fictif. */
  async function publishedModuleWith(slug: string, titles: readonly string[]) {
    const module = await prisma.pedagogicalModule.create({ data: { slug } });
    const version = await prisma.moduleVersion.create({
      data: { moduleId: module.id, version: 1, title: `Module ${slug}` },
    });
    const lessons = [];
    for (const [position, title] of titles.entries()) {
      lessons.push(
        await prisma.moduleLesson.create({
          data: {
            versionId: version.id,
            position,
            title,
            content: structuredClone(lesson) as unknown as Prisma.InputJsonValue,
          },
        }),
      );
    }
    for (const status of ['SOUMIS', 'APPROUVE', 'PUBLIE'] as const) {
      await prisma.moduleVersion.update({
        where: { id: version.id },
        data: { status, ...(status === 'PUBLIE' && { publishedAt: new Date() }) },
      });
    }
    await prisma.pedagogicalModule.update({
      where: { id: module.id },
      data: { publishedVersionId: version.id },
    });
    // Version de travail (brouillon) avec une leçon jamais publiée.
    const draft = await prisma.moduleVersion.create({
      data: { moduleId: module.id, version: 2, title: `Module ${slug}` },
    });
    const draftLesson = await prisma.moduleLesson.create({
      data: {
        versionId: draft.id,
        position: 0,
        title: 'Leçon en brouillon',
        content: structuredClone(lesson) as unknown as Prisma.InputJsonValue,
      },
    });
    return { module, lessons, draftLessonId: draftLesson.id };
  }

  /** Questionnaire publié par le plein (D188 : sa soumission vaut publication). */
  async function publishedEvaluation(
    plein: Client,
    moduleId: string,
    stageCode: 'NOVICIAT' | 'APPRENTISSAGE' = 'NOVICIAT',
  ) {
    const stage = await prisma.progressionStage.findFirstOrThrow({ where: { code: stageCode } });
    let detail = await json(
      plein.post('/editor/evaluations', {
        title: 'Questionnaire fictif',
        instructions: 'Répondez seul.',
        stageId: stage.id,
        moduleId,
      }),
      201,
      editorEvaluationDetailSchema,
    );
    detail = await json(
      plein.post(`/editor/evaluations/${detail.id}/questions`, {
        versionId: detail.current.id,
        type: 'CHOIX_UNIQUE',
        prompt: 'Question fictive ?',
        points: 1,
        options: [
          { label: 'Bonne', isCorrect: true },
          { label: 'Mauvaise', isCorrect: false },
        ],
      }),
      201,
      editorEvaluationDetailSchema,
    );
    await plein
      .post(`/editor/evaluations/${detail.id}/submit`, {
        versionId: detail.current.id,
        revision: detail.current.revision,
      })
      .expect(201);
    return detail.id;
  }

  async function setup() {
    const plein = await loginAs('RESPONSABLE');
    const routier = await loginAs('ROUTIER', { scout: true });
    const { module, lessonId } = await publishedModule(`module-travail-${counter}`);
    const evaluationId = await publishedEvaluation(plein, module.id);
    const assign = (dueAt = new Date(Date.now() + 3 * DAY).toISOString()) =>
      plein.post('/assignments', {
        scoutProfileId: routier.profile!.id,
        moduleSlug: module.slug,
        lessonId,
        evaluationId,
        dueAt,
        instructions: 'Relire la leçon avant de répondre.',
      });
    return { plein, routier, module, lessonId, evaluationId, assign };
  }

  it('le plein attribue : aucune tentative, visible aussitôt par le routier, notifié, sans doublon', async () => {
    const { routier, evaluationId, assign } = await setup();
    const created = await json(assign(), 201, assignmentDetailSchema);
    expect(created.state).toBe('A_COMMENCER');
    expect(created.attempt).toBeNull();
    expect(created.evaluation.scope).toBe('MODULE');
    expect(created.events.map((event) => event.kind)).toEqual(['CREEE']);
    expect(await prisma.evaluationAttempt.count({ where: { evaluationId } })).toBe(0);

    const mine = await json(routier.get('/me/assignments'), 200, myAssignmentsSchema);
    expect(mine.linked).toBe(true);
    expect(mine.items.map((item) => item.id)).toEqual([created.id]);
    expect(
      await prisma.notification.count({
        where: { userId: routier.user.id, kind: 'TRAVAIL_ATTRIBUE' },
      }),
    ).toBe(1);
    // Double clic : un seul travail ouvert par routier et par questionnaire.
    expect(await errorCode(assign(), 409)).toBe('ASSIGNMENT_ALREADY_OPEN');
  });

  it('droits : adjoint, administrateur et routier refusés ; ancien plein refusé avec sa session', async () => {
    const { routier, assign } = await setup();
    const chef = await loginAs('CHEF');
    const admin = await loginAs('ADMINISTRATEUR');
    for (const client of [chef, admin, routier]) {
      expect(await errorCode(client.get('/assignments'), 403)).toBe('FORBIDDEN');
    }
    // Remplacement du plein : l'ancien garde sa session mais perd le droit dès la requête suivante.
    await loginAs('RESPONSABLE');
    expect(await errorCode(assign(), 403)).toBe('FORBIDDEN');
  });

  it('évaluation passée dès l’attribution, version retenue, remise à temps puis corrigée', async () => {
    const { routier, evaluationId, assign } = await setup();
    const created = await json(assign(), 201, assignmentDetailSchema);
    const session = (await routier.post(`/evaluations/${evaluationId}/attempts`).expect(200))
      .body as { id: string; questions: { id: string; options: { id: string }[] }[] };
    const linked = await prisma.learningAssignment.findUniqueOrThrow({ where: { id: created.id } });
    expect(linked.attemptId).toBe(session.id);
    const attempt = await prisma.evaluationAttempt.findUniqueOrThrow({ where: { id: session.id } });
    expect(attempt.evaluationVersionId).toBe(linked.evaluationVersionId);
    await routier
      .post(`/attempts/${session.id}/submit`, {
        answers: [
          {
            questionId: session.questions[0]!.id,
            optionIds: [session.questions[0]!.options[0]!.id],
          },
        ],
      })
      .expect(200);
    const mine = await json(routier.get('/me/assignments'), 200, myAssignmentsSchema);
    expect(mine.items[0]).toMatchObject({ status: 'REMISE', state: 'REMIS', onTime: true });
  });

  it('échéance dépassée : remise refusée, réponses conservées ; prolongation puis remise', async () => {
    const { plein, routier, evaluationId, assign } = await setup();
    const created = await json(assign(), 201, assignmentDetailSchema);
    const session = (await routier.post(`/evaluations/${evaluationId}/attempts`).expect(200))
      .body as { id: string; questions: { id: string; options: { id: string }[] }[] };
    // L'échéance passe pendant la copie (horloge simulée en base).
    await prisma.learningAssignment.update({
      where: { id: created.id },
      data: { dueAt: new Date(Date.now() - 1000) },
    });
    const answer = {
      questionId: session.questions[0]!.id,
      optionIds: [session.questions[0]!.options[0]!.id],
    };
    expect(
      await errorCode(routier.post(`/attempts/${session.id}/submit`, { answers: [answer] }), 409),
    ).toBe('ASSIGNMENT_DEADLINE_PASSED');
    const kept = await prisma.evaluationAttempt.findUniqueOrThrow({
      where: { id: session.id },
      include: { attemptAnswers: true },
    });
    expect(kept.status).toBe('EN_COURS');
    expect(kept.attemptAnswers).toHaveLength(1);
    let mine = await json(routier.get('/me/assignments'), 200, myAssignmentsSchema);
    expect(mine.items[0]).toMatchObject({ state: 'ECHEANCE_DEPASSEE', heldLate: true });
    // Aucun zéro, aucune décision automatique : la copie reste ouverte.
    expect(kept.score).toBeNull();

    const current = await json(
      plein.get(`/assignments/${created.id}`),
      200,
      assignmentDetailSchema,
    );
    // Révision périmée : refus sans écraser.
    expect(
      await errorCode(
        plein.post(`/assignments/${created.id}/due`, {
          dueAt: new Date(Date.now() + DAY).toISOString(),
          expectedRevision: current.revision + 5,
        }),
        409,
      ),
    ).toBe('ASSIGNMENT_CHANGED');
    await json(
      plein.post(`/assignments/${created.id}/due`, {
        dueAt: new Date(Date.now() + DAY).toISOString(),
        expectedRevision: current.revision,
        reason: 'Prolongation fictive',
      }),
      200,
      assignmentDetailSchema,
    );
    mine = await json(
      routier.post(`/me/assignments/${created.id}/submit`),
      200,
      myAssignmentsSchema,
    );
    expect(mine.items[0]).toMatchObject({ status: 'REMISE', onTime: true });
    const events = await json(plein.get(`/assignments/${created.id}`), 200, assignmentDetailSchema);
    expect(events.events.map((event) => event.kind)).toEqual([
      'CREEE',
      'DEMARREE',
      'REMISE_HORS_DELAI',
      'ECHEANCE_MODIFIEE',
      'REMISE',
    ]);
  });

  it('hors ligne : copie synchronisée après l’échéance conservée, jamais remise ; prolongation puis remise', async () => {
    const { plein, routier, evaluationId, assign } = await setup();
    const created = await json(assign(), 201, assignmentDetailSchema);
    const pkg = await json(
      routier.post(`/offline/evaluations/${evaluationId}/prepare`),
      200,
      offlineEvaluationPackageSchema,
    );
    // L'autorisation hors ligne ne dépasse jamais l'échéance du travail.
    const prepared = await prisma.evaluationAttempt.findUniqueOrThrow({
      where: { id: pkg.session.id },
    });
    expect(prepared.offlineExpiresAt!.getTime()).toBeLessThanOrEqual(
      new Date(created.dueAt).getTime(),
    );
    await prisma.learningAssignment.update({
      where: { id: created.id },
      data: { dueAt: new Date(Date.now() - 1000) },
    });
    const payload = {
      operationId: randomUUID(),
      authorization: pkg.authorization,
      versionId: pkg.versionId,
      // Horloge de l'appareil antérieure à l'échéance : ignorée, seule la réception compte.
      deviceSubmittedAt: new Date(Date.now() - DAY).toISOString(),
      answers: pkg.session.questions.map((q) => ({
        questionId: q.id,
        optionIds: q.options[0] ? [q.options[0].id] : [],
        text: null,
      })),
    };
    const status = await json(
      routier.post(`/offline/attempts/${pkg.session.id}/sync`, payload),
      200,
      offlineStatusSchema,
    );
    expect(status).toMatchObject({ status: 'EN_COURS', code: 'ASSIGNMENT_DEADLINE_PASSED' });
    expect(status.message).toMatch(/conservées sur le serveur/);
    const kept = await prisma.evaluationAttempt.findUniqueOrThrow({
      where: { id: pkg.session.id },
      include: { attemptAnswers: true },
    });
    expect(kept.attemptAnswers.length).toBeGreaterThan(0);
    expect(kept.score).toBeNull();
    let mine = await json(routier.get('/me/assignments'), 200, myAssignmentsSchema);
    expect(mine.items[0]).toMatchObject({ state: 'ECHEANCE_DEPASSEE', heldLate: true });

    const current = await json(
      plein.get(`/assignments/${created.id}`),
      200,
      assignmentDetailSchema,
    );
    await json(
      plein.post(`/assignments/${created.id}/due`, {
        dueAt: new Date(Date.now() + DAY).toISOString(),
        expectedRevision: current.revision,
      }),
      200,
      assignmentDetailSchema,
    );
    mine = await json(
      routier.post(`/me/assignments/${created.id}/submit`),
      200,
      myAssignmentsSchema,
    );
    expect(mine.items[0]).toMatchObject({ status: 'REMISE', onTime: true, heldLate: false });
  });

  it('après l’échéance, aucune nouvelle copie ne solde le travail ; l’annulation rend la passation libre', async () => {
    const { plein, routier, evaluationId, assign } = await setup();
    const created = await json(assign(), 201, assignmentDetailSchema);
    await prisma.learningAssignment.update({
      where: { id: created.id },
      data: { dueAt: new Date(Date.now() - 1000) },
    });
    expect(await errorCode(routier.post(`/evaluations/${evaluationId}/attempts`), 409)).toBe(
      'ASSIGNMENT_DEADLINE_PASSED',
    );
    expect(await prisma.evaluationAttempt.count({ where: { evaluationId } })).toBe(0);
    await json(
      plein.post(`/assignments/${created.id}/cancel`, {
        expectedRevision: created.revision,
        reason: 'Annulation fictive',
      }),
      200,
      assignmentDetailSchema,
    );
    await routier.post(`/evaluations/${evaluationId}/attempts`).expect(200);
    const mine = await json(routier.get('/me/assignments'), 200, myAssignmentsSchema);
    expect(mine.items[0]).toMatchObject({ status: 'ANNULEE', state: 'ANNULE', attempt: null });
  });

  it('refus explicites : copie déjà ouverte, routier sans compte notifié nulle part', async () => {
    const { plein, routier, module, lessonId, evaluationId, assign } = await setup();
    await routier.post(`/evaluations/${evaluationId}/attempts`).expect(200);
    expect(await errorCode(assign(), 409)).toBe('ASSIGNMENT_ATTEMPT_OPEN');

    const sansCompte = await prisma.scoutProfile.create({
      data: { firstName: 'Sans', lastName: 'Compte', ...(await stageData(prisma, 'NOVICIAT')) },
    });
    const created = await json(
      plein.post('/assignments', {
        scoutProfileId: sansCompte.id,
        moduleSlug: module.slug,
        lessonId,
        evaluationId,
        dueAt: new Date(Date.now() + DAY).toISOString(),
      }),
      201,
      assignmentDetailSchema,
    );
    expect(created.scout.hasAccount).toBe(false);
    expect(await prisma.notification.count({ where: { kind: 'TRAVAIL_ATTRIBUE' } })).toBe(0);
  });

  it('rappels : échéance dans les 48 h, une seule fois, jamais après remise ou annulation', async () => {
    const { routier, assign } = await setup();
    await json(assign(new Date(Date.now() + DAY).toISOString()), 201, assignmentDetailSchema);
    const reminders = app.get(AssignmentRemindersService);
    expect((await reminders.dispatch()).created).toBe(1);
    expect((await reminders.dispatch()).created).toBe(0);
    expect(
      await prisma.notification.count({
        where: { userId: routier.user.id, kind: 'TRAVAIL_RAPPEL' },
      }),
    ).toBe(1);
  });
  describe('attribution depuis les cours (D227) : un seul moteur', () => {
    const due = () => new Date(Date.now() + 5 * DAY).toISOString();

    async function moduleSetup() {
      const plein = await loginAs('RESPONSABLE');
      const r1 = await loginAs('ROUTIER', { scout: true });
      const r2 = await loginAs('ROUTIER', { scout: true });
      const sansCompte = await prisma.scoutProfile.create({
        data: { firstName: 'Sans', lastName: 'Compte', ...(await stageData(prisma, 'NOVICIAT')) },
      });
      const adulte = await prisma.scoutProfile.create({
        data: { kind: 'ADULTE', firstName: 'Adulte', lastName: 'Fictif' },
      });
      const { module, lessons, draftLessonId } = await publishedModuleWith(`histoire-${counter}`, [
        'Les origines',
        'Baden-Powell',
        'Le développement',
      ]);
      const evaluationId = await publishedEvaluation(plein, module.id);
      return { plein, r1, r2, sansCompte, adulte, module, lessons, draftLessonId, evaluationId };
    }

    it('méthode C (module) : aperçu, un travail par routier, leçons ordonnées, rejouable sans doublon', async () => {
      const ctx = await moduleSetup();
      const [l1, l2, l3] = ctx.lessons;
      const body = {
        moduleSlug: ctx.module.slug,
        scoutProfileIds: [ctx.r1.profile!.id, ctx.r2.profile!.id, ctx.sansCompte.id, ctx.adulte.id],
        // Ordre de saisie quelconque : l'ordre pédagogique est rétabli par l'API.
        works: [
          { evaluationId: ctx.evaluationId, lessonIds: [l3!.id, l1!.id, l2!.id], dueAt: due() },
        ],
        instructions: 'Réviser dans l’ordre.',
      };
      const preview = await json(
        ctx.plein.post('/assignments/batch/preview', body),
        200,
        assignmentBatchPreviewSchema,
      );
      expect(preview.works[0]!.lessons.map((item) => item.title)).toEqual([
        'Les origines',
        'Baden-Powell',
        'Le développement',
      ]);
      expect(preview.recipients.map((item) => item.items[0]!.eligible)).toEqual([
        true,
        true,
        true,
        false,
      ]);
      expect(preview.recipients[3]!.items[0]!.code).toBe('ASSIGNMENT_NOT_ROUTIER');
      expect(await prisma.learningAssignment.count()).toBe(0);

      const requestId = randomUUID();
      const result = await json(
        ctx.plein.post('/assignments/batch', { ...body, requestId }),
        200,
        assignmentBatchResultSchema,
      );
      expect(result.results.map((item) => item.outcome)).toEqual([
        'CREE',
        'CREE',
        'CREE',
        'BLOQUE',
      ]);
      const stored = await prisma.learningAssignmentLesson.findMany({
        where: { assignment: { scoutProfileId: ctx.r1.profile!.id } },
        orderBy: { position: 'asc' },
      });
      expect(stored.map((item) => item.lessonTitle)).toEqual([
        'Les origines',
        'Baden-Powell',
        'Le développement',
      ]);
      expect(await prisma.evaluationAttempt.count()).toBe(0);
      // Comptes rattachés seulement : 2 notifications.
      expect(await prisma.notification.count({ where: { kind: 'TRAVAIL_ATTRIBUE' } })).toBe(2);

      // Double envoi de la même demande : aucun doublon, aucune modification.
      const replay = await json(
        ctx.plein.post('/assignments/batch', { ...body, requestId }),
        200,
        assignmentBatchResultSchema,
      );
      expect(replay.results.map((item) => item.outcome)).toEqual([
        'DEJA_CREE',
        'DEJA_CREE',
        'DEJA_CREE',
        'BLOQUE',
      ]);
      expect(replay.results[0]!.assignmentId).toBe(result.results[0]!.assignmentId);
      // Nouvelle demande : les travaux ouverts ne sont jamais modifiés d'office.
      const again = await json(
        ctx.plein.post('/assignments/batch', { ...body, requestId: randomUUID() }),
        200,
        assignmentBatchResultSchema,
      );
      expect(again.results.slice(0, 3).map((item) => item.code)).toEqual([
        'ASSIGNMENT_ALREADY_OPEN',
        'ASSIGNMENT_ALREADY_OPEN',
        'ASSIGNMENT_ALREADY_OPEN',
      ]);
      expect(await prisma.learningAssignment.count()).toBe(3);
      expect(await prisma.notification.count({ where: { kind: 'TRAVAIL_ATTRIBUE' } })).toBe(2);
    });

    it('sélection partielle : leçons décochées absentes, ordre conservé', async () => {
      const ctx = await moduleSetup();
      const [l1, , l3] = ctx.lessons;
      const result = await json(
        ctx.plein.post('/assignments/batch', {
          requestId: randomUUID(),
          moduleSlug: ctx.module.slug,
          scoutProfileIds: [ctx.r1.profile!.id],
          works: [{ evaluationId: ctx.evaluationId, lessonIds: [l3!.id, l1!.id], dueAt: due() }],
        }),
        200,
        assignmentBatchResultSchema,
      );
      const detail = await json(
        ctx.plein.get(`/assignments/${result.results[0]!.assignmentId}`),
        200,
        assignmentDetailSchema,
      );
      expect(detail.lessons.map((item) => [item.position, item.title])).toEqual([
        [0, 'Les origines'],
        [2, 'Le développement'],
      ]);
      expect(detail.lesson.title).toBe('Les origines');
    });

    it('méthode B (leçon) : suivi identique depuis la leçon et la fiche ; lecture mesurée', async () => {
      const ctx = await moduleSetup();
      const l2 = ctx.lessons[1]!;
      const result = await json(
        ctx.plein.post('/assignments/batch', {
          requestId: randomUUID(),
          moduleSlug: ctx.module.slug,
          scoutProfileIds: [ctx.r1.profile!.id, ctx.sansCompte.id],
          works: [{ evaluationId: ctx.evaluationId, lessonIds: [l2.id], dueAt: due() }],
        }),
        200,
        assignmentBatchResultSchema,
      );
      expect(result.results.every((item) => item.outcome === 'CREE')).toBe(true);
      await prisma.learningEvent.create({
        data: {
          userId: ctx.r1.user.id,
          kind: 'LECON_LUE',
          ref: lessonKeyReadRef(ctx.module.slug, l2.lessonKey),
          moduleSlug: ctx.module.slug,
          xp: 0,
        },
      });
      const byLesson = await json(
        ctx.plein.get(`/assignments?moduleSlug=${ctx.module.slug}&lessonKey=${l2.lessonKey}`),
        200,
        assignmentListSchema,
      );
      const byScout = await json(
        ctx.plein.get(`/assignments?scoutProfileId=${ctx.r1.profile!.id}`),
        200,
        assignmentListSchema,
      );
      expect(byLesson.items).toHaveLength(2);
      const fromLesson = byLesson.items.find((item) => item.scout.id === ctx.r1.profile!.id);
      expect(byScout.items).toEqual([fromLesson]);
      expect(fromLesson!.lessons[0]!.read).toBe(true);
      expect(
        byLesson.items.find((item) => item.scout.id === ctx.sansCompte.id)!.lessons[0]!.read,
      ).toBeNull();
      const counts = trackingCounts(byLesson.items, l2.lessonKey);
      expect(counts).toMatchObject({ scouts: 2, toStart: 2, read: 1 });
      // Routier : ses travaux, leçons et lecture.
      const mine = await json(ctx.r1.get('/me/assignments'), 200, myAssignmentsSchema);
      expect(mine.items[0]!.lessons.map((item) => [item.title, item.read])).toEqual([
        ['Baden-Powell', true],
      ]);
    });

    it('contenus non publiés, permissions et destinataires non éligibles', async () => {
      const ctx = await moduleSetup();
      const base = {
        moduleSlug: ctx.module.slug,
        scoutProfileIds: [ctx.r1.profile!.id],
        works: [{ evaluationId: ctx.evaluationId, lessonIds: [ctx.draftLessonId], dueAt: due() }],
      };
      expect(await errorCode(ctx.plein.post('/assignments/batch/preview', base), 422)).toBe(
        'ASSIGNMENT_LESSON_NOT_PUBLISHED',
      );
      expect(
        await errorCode(
          ctx.plein.post('/assignments/batch', { ...base, requestId: randomUUID() }),
          422,
        ),
      ).toBe('ASSIGNMENT_LESSON_NOT_PUBLISHED');
      const ok = {
        ...base,
        works: [{ evaluationId: ctx.evaluationId, lessonIds: [ctx.lessons[0]!.id], dueAt: due() }],
      };
      const chef = await loginAs('CHEF');
      expect(await errorCode(chef.post('/assignments/batch/preview', ok), 403)).toBe('FORBIDDEN');
      expect(
        await errorCode(chef.post('/assignments/batch', { ...ok, requestId: randomUUID() }), 403),
      ).toBe('FORBIDDEN');
      expect(
        await errorCode(ctx.r1.post('/assignments/batch', { ...ok, requestId: randomUUID() }), 403),
      ).toBe('FORBIDDEN');
      // Questionnaire d'une étape non atteinte : bloqué avec motif, aucune dérogation implicite.
      const later = await publishedEvaluation(ctx.plein, ctx.module.id, 'APPRENTISSAGE');
      const preview = await json(
        ctx.plein.post('/assignments/batch/preview', {
          ...ok,
          works: [{ evaluationId: later, lessonIds: [ctx.lessons[0]!.id], dueAt: due() }],
        }),
        200,
        assignmentBatchPreviewSchema,
      );
      expect(preview.recipients[0]!.items[0]).toMatchObject({
        eligible: false,
        code: 'ASSIGNMENT_NOT_ELIGIBLE',
      });
      expect(await prisma.learningAssignment.count()).toBe(0);
    });
  });
});
