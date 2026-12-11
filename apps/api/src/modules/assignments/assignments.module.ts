import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EvaluationsModule } from '../evaluations/evaluations.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AssignmentRemindersService } from './assignment-reminders.service.js';
import { AssignmentsController, MyAssignmentsController } from './assignments.controller.js';
import { AssignmentsService } from './assignments.service.js';

/**
 * Travaux attribués (D224) : une leçon, un questionnaire publié et une date limite, attribués par le
 * responsable plein en fonction à un routier. Raccordés aux tentatives par `assignment-link.ts`.
 */
@Module({
  imports: [AuthModule, EvaluationsModule, NotificationsModule],
  controllers: [AssignmentsController, MyAssignmentsController],
  providers: [AssignmentsService, AssignmentRemindersService],
  exports: [AssignmentRemindersService],
})
export class AssignmentsModule {}
