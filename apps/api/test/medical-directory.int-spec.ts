import { randomBytes } from 'node:crypto';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  apiErrorSchema,
  CSRF_HEADER,
  medicalDirectorySchema,
  medicalRecordSchema,
} from '@tesla/shared';
import request from 'supertest';
import { type App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { validateEnv } from '../src/config/env.js';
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

// Consultation des fiches médicales par le plein en fonction (D225) : routiers et chefs, lecture
// seule, journalisée sans contenu ; refus pour tout autre rôle et pour l'ancien plein.
const PASSWORD = 'phrase-fictive-de-test-02';
const SECRET_TEXT = 'Allergie-fictive-pour-le-plein-QWE';

describe('Fiches médicales consultées par le plein (intégration PostgreSQL)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  let counter = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl();
    process.env.MEDICAL_DATA_KEY = randomBytes(32).toString('base64');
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
    delete process.env.MEDICAL_DATA_KEY;
    await app?.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  async function loginAs(
    persona: TestPersona,
    options: {
      role?: 'ROUTIER' | 'ADULTE' | 'ENCADREMENT' | 'ADMINISTRATEUR';
      scout?: boolean;
    } = {},
  ) {
    counter += 1;
    const role = options.role ?? personaRole(persona);
    const user = await prisma.user.create({
      data: {
        email: `annuaire${counter}@example.test`,
        firstName: 'Fictif',
        lastName: `${persona} ${counter}`,
        role,
        passwordHash,
      },
    });
    await grantPersona(prisma, user.id, persona);
    if (options.scout) {
      await prisma.scoutProfile.create({
        data: {
          userId: user.id,
          kind: role === 'ADULTE' ? 'ADULTE' : 'ROUTIER',
          firstName: 'Fictif',
          lastName: `${persona} ${counter}`,
          ...(role === 'ADULTE' ? {} : await stageData(prisma, 'NOVICIAT')),
        },
      });
    }
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/v1/auth/login')
      .set(CSRF_HEADER, '1')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    return {
      user,
      get: (path: string) => agent.get(`/api/v1${path}`),
      put: (path: string, body: object) =>
        agent.put(`/api/v1${path}`).set(CSRF_HEADER, '1').send(body),
      del: (path: string, body: object) =>
        agent.delete(`/api/v1${path}`).set(CSRF_HEADER, '1').send(body),
    };
  }

  const fill = (client: Awaited<ReturnType<typeof loginAs>>) =>
    client
      .put('/me/medical-record', { expectedRevision: null, data: { allergies: SECRET_TEXT } })
      .expect(200);

  it('annuaire : routiers (avec et sans compte) et chefs, état du dossier, aucun détail de santé', async () => {
    const plein = await loginAs('RESPONSABLE');
    const routier = await loginAs('ROUTIER', { scout: true });
    const chef = await loginAs('CHEF');
    await loginAs('ADMINISTRATEUR');
    await loginAs('ROUTIER', { role: 'ADULTE', scout: true });
    await prisma.scoutProfile.create({
      data: { firstName: 'Sans', lastName: 'Compte', ...(await stageData(prisma, 'NOVICIAT')) },
    });
    await fill(routier);

    const response = await plein.get('/medical-records/holders').expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(response.body)).not.toContain(SECRET_TEXT);
    const directory = medicalDirectorySchema.parse(response.body);
    const byName = Object.fromEntries(directory.items.map((item) => [item.lastName, item]));
    expect(byName[routier.user.lastName]).toMatchObject({ kind: 'ROUTIER', status: 'RENSEIGNEE' });
    expect(byName[chef.user.lastName]).toMatchObject({ kind: 'CHEF', status: 'NON_RENSEIGNEE' });
    expect(byName['Compte']).toMatchObject({ status: 'SANS_COMPTE', userId: null });
    // Ni l'administrateur, ni l'adulte, ni le plein lui-même.
    expect(directory.items).toHaveLength(3);

    const chefs = medicalDirectorySchema.parse(
      (await plein.get('/medical-records/holders?filter=CHEFS').expect(200)).body,
    );
    expect(chefs.items.map((item) => item.kind)).toEqual(['CHEF']);
  });

  it('lecture seule d’un routier et d’un chef, déchiffrée pour le titulaire, journalisée sans contenu', async () => {
    const plein = await loginAs('RESPONSABLE');
    const routier = await loginAs('ROUTIER', { scout: true });
    const chef = await loginAs('CHEF');
    await fill(routier);
    await fill(chef);
    for (const holder of [routier, chef]) {
      const response = await plein.get(`/medical-records/holders/${holder.user.id}`).expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      const read = medicalRecordSchema.parse(response.body);
      expect(read.record?.data.allergies).toBe(SECRET_TEXT);
      expect(read.holder.lastName).toBe(holder.user.lastName);
    }
    const audits = await prisma.auditLog.findMany({ where: { action: 'medical.viewed' } });
    expect(audits).toHaveLength(2);
    expect(JSON.stringify(audits)).not.toContain(SECRET_TEXT);
    // Aucune écriture sur la fiche d'autrui : aucune route ne l'accepte.
    await plein.put(`/medical-records/holders/${routier.user.id}`, {}).expect(404);
    await plein.del(`/medical-records/holders/${routier.user.id}`, {}).expect(404);
  });

  it('refus : adjoint, assistant, administrateur, routier ; hors périmètre = 404 uniforme', async () => {
    const plein = await loginAs('RESPONSABLE');
    const routier = await loginAs('ROUTIER', { scout: true });
    const chef = await loginAs('CHEF');
    const admin = await loginAs('ADMINISTRATEUR');
    const adulte = await loginAs('ROUTIER', { role: 'ADULTE', scout: true });
    for (const client of [chef, admin, routier, adulte]) {
      expect(
        apiErrorSchema.parse((await client.get('/medical-records/holders').expect(403)).body).code,
      ).toBe('FORBIDDEN');
      await client.get(`/medical-records/holders/${routier.user.id}`).expect(403);
    }
    for (const outside of [admin.user.id, adulte.user.id, plein.user.id, crypto.randomUUID()]) {
      expect(
        apiErrorSchema.parse(
          (await plein.get(`/medical-records/holders/${outside}`).expect(404)).body,
        ).code,
      ).toBe('MEDICAL_HOLDER_NOT_FOUND');
    }
    // Le titulaire conserve ses opérations personnelles (administrateur compris, D191).
    await fill(admin);
  });

  it('ancien plein : accès retiré dès la requête suivante, avec la même session', async () => {
    const plein = await loginAs('RESPONSABLE');
    const routier = await loginAs('ROUTIER', { scout: true });
    await plein.get(`/medical-records/holders/${routier.user.id}`).expect(200);
    await loginAs('RESPONSABLE');
    await plein.get('/medical-records/holders').expect(403);
    await plein.get(`/medical-records/holders/${routier.user.id}`).expect(403);
  });
});
