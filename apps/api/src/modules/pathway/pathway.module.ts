import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { CatchUpRemindersService } from './catch-up-reminders.service.js';
import { MembershipService } from './membership.service.js';
import { PathwayController } from './pathway.controller.js';
import { PathwayService } from './pathway.service.js';
import { PriorStagesController } from './prior-stages.controller.js';
import { PriorStagesService } from './prior-stages.service.js';
import { StageAnnouncementsService } from './stage-announcements.service.js';
import { StageOverridesController } from './stage-overrides.controller.js';
import { StageOverridesService } from './stage-overrides.service.js';

/**
 * Parcours des routiers : étape calculée selon l'âge (D173), exception de secours (D176),
 * rattrapages et leur verrou (D177), parcours antérieur (D181), appartenance à la branche et annonces
 * de passage d'étape. Calculs purs dans `computed-stage.ts`, `catch-up-lock.ts`, `age-rules.ts`.
 */
@Module({
  imports: [NotificationsModule],
  controllers: [PathwayController, StageOverridesController, PriorStagesController],
  providers: [
    PathwayService,
    MembershipService,
    StageOverridesService,
    PriorStagesService,
    CatchUpRemindersService,
    StageAnnouncementsService,
  ],
  exports: [PathwayService, MembershipService, CatchUpRemindersService, StageAnnouncementsService],
})
export class PathwayModule {}
