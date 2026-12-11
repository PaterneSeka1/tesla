import {
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  deleteMedicalRecordInputSchema,
  LEADER_FUNCTION_LABELS,
  type MedicalDirectory,
  type MedicalDirectoryEntry,
  medicalDirectoryQuerySchema,
  type MedicalHolder,
  type MedicalRecord,
  medicalRecordDataSchema,
  saveMedicalRecordInputSchema,
} from '@tesla/shared';
import { type Actor } from '../../common/actor.js';
import { assertCan } from '../../common/permissions.js';
import { parseInput } from '../../common/validation.js';
import { ENV } from '../../config/config.module.js';
import { type Env } from '../../config/env.js';
import { type Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { assertCanAtWrite } from '../auth/write-authority.js';
import { openMedicalData, parseMedicalKey, sealMedicalData } from './medical-crypto.js';

const recordChanged = () =>
  new ConflictException({
    code: 'MEDICAL_RECORD_CHANGED',
    message:
      'Votre fiche médicale a été modifiée entre-temps (autre appareil ou autre onglet). Rechargez-la avant de reprendre vos changements.',
  });

const holderNotFound = () =>
  new NotFoundException({
    code: 'MEDICAL_HOLDER_NOT_FOUND',
    message: 'Fiche introuvable.',
  });

/** Routiers concernés : fiches routier actives (jamais les adultes, D185). */
const routierWhere = {
  kind: 'ROUTIER',
  isActive: true,
} as const satisfies Prisma.ScoutProfileWhereInput;

/** Chefs concernés : comptes d'encadrement actifs. */
const chefWhere = { role: 'ENCADREMENT', isActive: true } as const satisfies Prisma.UserWhereInput;

/**
 * Fiche médicale (D135–D137, D191, D225). Opérations personnelles (`/me/medical-record`) : sur le
 * compte de l'acteur seul, administrateur compris (D191). Consultation d'autrui (D225) : responsable
 * plein **en fonction** seulement (`medicalRecord.readAny`, revérifiée en base à chaque lecture), en
 * lecture seule, limitée aux routiers et aux chefs ; aucune modification, suppression ni export
 * d'une fiche tierce. Le déchiffrement utilise toujours l'identité du **titulaire**. Le journal
 * d'audit ne retient que l'action, le titulaire et la révision, jamais le contenu.
 */
@Injectable()
export class MedicalRecordsService {
  private readonly logger = new Logger(MedicalRecordsService.name);
  private readonly key: Buffer | null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) env: Env,
  ) {
    this.key = env.MEDICAL_DATA_KEY ? parseMedicalKey(env.MEDICAL_DATA_KEY) : null;
  }

  /** Titulaire habilité (tout compte, D191) et clé configurée. */
  private requireKey(actor: Actor): Buffer {
    assertCan(actor, 'medicalRecord.own');
    return this.requireStoredKey();
  }

  private requireStoredKey(): Buffer {
    if (!this.key) {
      throw new ServiceUnavailableException({
        code: 'MEDICAL_RECORDS_UNAVAILABLE',
        message: 'Les fiches médicales ne sont pas encore disponibles sur cette installation.',
      });
    }
    return this.key;
  }

  async read(actor: Actor): Promise<MedicalRecord> {
    const key = this.requireKey(actor);
    const [holder, row] = await Promise.all([
      this.holder(actor.userId),
      this.prisma.medicalRecord.findUnique({ where: { userId: actor.userId } }),
    ]);
    return this.present(key, actor.userId, holder, row);
  }

  /**
   * Annuaire médical du plein (D225) : identité et état du dossier, jamais un détail de santé.
   * Routiers sans compte compris (« sans compte », aucune fiche possible dans le modèle actuel).
   */
  async directory(actor: Actor, query: unknown): Promise<MedicalDirectory> {
    assertCan(actor, 'medicalRecord.readAny');
    const { search, filter } = parseInput(medicalDirectoryQuerySchema, query);
    const words = search ? search.split(/\s+/).filter(Boolean) : [];
    const nameFilter = (field: 'profile' | 'user') =>
      words.map((word) => ({
        OR: [
          { firstName: { contains: word, mode: 'insensitive' as const } },
          { lastName: { contains: word, mode: 'insensitive' as const } },
          ...(field === 'profile'
            ? [{ matricule: { contains: word, mode: 'insensitive' as const } }]
            : []),
        ],
      }));
    return this.prisma.$transaction(async (tx) => {
      await assertCanAtWrite(tx, actor, 'medicalRecord.readAny');
      const items: MedicalDirectoryEntry[] = [];
      if (filter !== 'CHEFS') {
        const profiles = await tx.scoutProfile.findMany({
          where: { ...routierWhere, AND: nameFilter('profile') },
          select: {
            id: true,
            userId: true,
            firstName: true,
            lastName: true,
            matricule: true,
            user: { select: { medicalRecord: { select: { updatedAt: true } } } },
            teamAssignments: {
              where: { endedAt: null },
              select: { team: { select: { name: true } } },
              take: 1,
            },
          },
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        });
        for (const profile of profiles) {
          const record = profile.user?.medicalRecord;
          items.push({
            userId: profile.userId,
            scoutProfileId: profile.id,
            firstName: profile.firstName,
            lastName: profile.lastName,
            matricule: profile.matricule,
            kind: 'ROUTIER',
            team: profile.teamAssignments[0]?.team.name ?? null,
            leaderFunction: null,
            status: !profile.userId ? 'SANS_COMPTE' : record ? 'RENSEIGNEE' : 'NON_RENSEIGNEE',
            updatedAt: record?.updatedAt.toISOString() ?? null,
          });
        }
      }
      if (filter !== 'ROUTIERS') {
        const chefs = await tx.user.findMany({
          where: { ...chefWhere, id: { not: actor.userId }, AND: nameFilter('user') },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            medicalRecord: { select: { updatedAt: true } },
            leadershipAssignments: {
              where: { endedAt: null },
              select: { function: true },
              take: 1,
            },
          },
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        });
        for (const chef of chefs) {
          const fn = chef.leadershipAssignments[0]?.function;
          items.push({
            userId: chef.id,
            scoutProfileId: null,
            firstName: chef.firstName,
            lastName: chef.lastName,
            matricule: null,
            kind: 'CHEF',
            team: null,
            leaderFunction: fn ? LEADER_FUNCTION_LABELS[fn] : null,
            status: chef.medicalRecord ? 'RENSEIGNEE' : 'NON_RENSEIGNEE',
            updatedAt: chef.medicalRecord?.updatedAt.toISOString() ?? null,
          });
        }
      }
      return { items };
    });
  }

  /**
   * Fiche d'un routier ou d'un chef, en lecture seule (D225). Hors du périmètre (adulte,
   * administrateur, compte inactif, inconnu) : 404 identique, sans révéler l'existence d'une fiche.
   * Chaque consultation est journalisée (lecteur, titulaire, révision), sans contenu.
   */
  async readFor(actor: Actor, holderUserId: string): Promise<MedicalRecord> {
    assertCan(actor, 'medicalRecord.readAny');
    const key = this.requireStoredKey();
    return this.prisma.$transaction(async (tx) => {
      await assertCanAtWrite(tx, actor, 'medicalRecord.readAny');
      if (holderUserId === actor.userId) throw holderNotFound();
      const target = await tx.user.findFirst({
        where: {
          id: holderUserId,
          OR: [chefWhere, { isActive: true, scoutProfile: routierWhere }],
        },
        select: { id: true },
      });
      if (!target) throw holderNotFound();
      const row = await tx.medicalRecord.findUnique({ where: { userId: target.id } });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: 'medical.viewed',
          entityType: 'MedicalRecord',
          entityId: target.id,
          metadata: { holderUserId: target.id, revision: row?.revision ?? null },
        },
      });
      const holder = await this.holder(target.id, tx);
      return this.present(key, target.id, holder, row);
    });
  }

  /** Déchiffrement avec l'identité du **titulaire** (jamais celle du lecteur). */
  private present(
    key: Buffer,
    holderUserId: string,
    holder: MedicalHolder,
    row: Awaited<ReturnType<PrismaService['medicalRecord']['findUnique']>>,
  ): MedicalRecord {
    if (!row) return { holder, record: null };
    let data;
    try {
      data = medicalRecordDataSchema.parse(openMedicalData(key, holderUserId, row));
    } catch {
      // Clé erronée ou contenu altéré : aucun détail dans le journal applicatif.
      this.logger.error(`Fiche médicale illisible (enregistrement ${row.id}).`);
      throw new InternalServerErrorException({
        code: 'MEDICAL_RECORD_UNREADABLE',
        message: 'Cette fiche médicale ne peut pas être lue pour le moment.',
      });
    }
    return {
      holder,
      record: {
        data,
        revision: row.revision,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      },
    };
  }

  /** Création (révision attendue nulle) ou modification, sans limite de nombre. */
  async save(actor: Actor, input: unknown): Promise<MedicalRecord> {
    const key = this.requireKey(actor);
    const { expectedRevision, data } = parseInput(saveMedicalRecordInputSchema, input);
    const sealed = sealMedicalData(key, actor.userId, data);
    await this.prisma.$transaction(async (tx) => {
      if (expectedRevision === null) {
        const created = await tx.medicalRecord.createManyAndReturn({
          data: [{ userId: actor.userId, ...sealed }],
          skipDuplicates: true,
          select: { id: true, revision: true },
        });
        if (created.length === 0) throw recordChanged();
        await tx.auditLog.create({
          data: {
            actorId: actor.userId,
            action: 'medical.created',
            entityType: 'MedicalRecord',
            entityId: created[0]!.id,
            metadata: { revision: 1 },
          },
        });
        return;
      }
      // Mise à jour conditionnelle : aucune écriture si la révision lue n'est plus la dernière.
      const updated = await tx.medicalRecord.updateManyAndReturn({
        where: { userId: actor.userId, revision: expectedRevision },
        data: { ...sealed, revision: { increment: 1 } },
        select: { id: true, revision: true },
      });
      if (updated.length === 0) throw recordChanged();
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: 'medical.updated',
          entityType: 'MedicalRecord',
          entityId: updated[0]!.id,
          metadata: { revision: updated[0]!.revision },
        },
      });
    });
    return this.read(actor);
  }

  /** Suppression à la demande du titulaire (droit à l'effacement) : aucune copie conservée. */
  async remove(actor: Actor, input: unknown): Promise<void> {
    this.requireKey(actor);
    const { expectedRevision } = parseInput(deleteMedicalRecordInputSchema, input);
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.medicalRecord.deleteMany({
        where: { userId: actor.userId, revision: expectedRevision },
      });
      if (deleted.count === 0) throw recordChanged();
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: 'medical.deleted',
          entityType: 'MedicalRecord',
          entityId: actor.userId,
        },
      });
    });
  }

  /** Fiche à imprimer : existante seulement ; l'export est journalisé (sans contenu). */
  async printable(
    actor: Actor,
  ): Promise<MedicalRecord & { record: NonNullable<MedicalRecord['record']> }> {
    const current = await this.read(actor);
    if (!current.record) {
      throw new NotFoundException({
        code: 'MEDICAL_RECORD_NOT_FOUND',
        message: 'Enregistrez d’abord votre fiche médicale.',
      });
    }
    await this.prisma.auditLog.create({
      data: {
        actorId: actor.userId,
        action: 'medical.exported',
        entityType: 'MedicalRecord',
        entityId: actor.userId,
        metadata: { revision: current.record.revision },
      },
    });
    return { holder: current.holder, record: current.record };
  }

  /** Identité affichée : compte, et fiche routier rattachée s'il y en a une (jamais recopiée). */
  private async holder(
    userId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<MedicalHolder> {
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        firstName: true,
        lastName: true,
        scoutProfile: {
          select: {
            firstName: true,
            lastName: true,
            birthDate: true,
            matricule: true,
            teamAssignments: {
              where: { endedAt: null },
              select: { team: { select: { name: true } } },
              take: 1,
            },
          },
        },
      },
    });
    const profile = user.scoutProfile;
    return {
      firstName: profile?.firstName ?? user.firstName,
      lastName: profile?.lastName ?? user.lastName,
      birthDate: profile?.birthDate ? profile.birthDate.toISOString().slice(0, 10) : null,
      matricule: profile?.matricule ?? null,
      team: profile?.teamAssignments[0]?.team.name ?? null,
    };
  }
}
