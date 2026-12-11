import { Injectable } from '@nestjs/common';
import { formatDeadline } from '@tesla/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type NotificationDraft,
  NotificationsService,
} from '../notifications/notifications.service.js';

/**
 * Fenêtre du rappel d'échéance (D224) : 48 h avant la date limite. Valeur technique de confort,
 * sans portée pédagogique (aucune sanction, aucun effet sur la remise).
 */
export const ASSIGNMENT_REMINDER_HOURS = 48;

/**
 * Rappels des travaux attribués (D224), par le traitement quotidien : un rappel par travail **ouvert**
 * (ni remis ni annulé) dont l'échéance tombe dans les 48 h, au routier ayant un compte actif.
 * Idempotent : la clé inclut l'échéance, si bien qu'une prolongation peut donner un nouveau rappel ;
 * un travail remis ou annulé n'est plus jamais relancé. Aucun contenu médical, aucune note.
 */
@Injectable()
export class AssignmentRemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async dispatch(now: Date = new Date()): Promise<{ created: number }> {
    const horizon = new Date(now.getTime() + ASSIGNMENT_REMINDER_HOURS * 60 * 60 * 1000);
    const rows = await this.prisma.learningAssignment.findMany({
      where: {
        closedAt: null,
        status: 'ACTIVE',
        dueAt: { gt: now, lte: horizon },
        scoutProfile: { user: { isActive: true, role: 'ROUTIER' } },
      },
      select: {
        id: true,
        dueAt: true,
        lessonTitle: true,
        scoutProfile: { select: { userId: true } },
      },
    });
    const drafts: NotificationDraft[] = rows.map((row) => ({
      userId: row.scoutProfile.userId!,
      kind: 'TRAVAIL_RAPPEL',
      title: 'Travail à remettre bientôt',
      body: `Leçon « ${row.lessonTitle} ». ${formatDeadline(row.dueAt.toISOString())}.`,
      link: '/mes-travaux',
      dedupeKey: `assignment:${row.id}:rappel:${row.dueAt.toISOString()}`,
    }));
    return { created: await this.notifications.createMany(drafts) };
  }
}
