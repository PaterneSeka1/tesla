import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { IdempotencyInterceptor } from './common/idempotency.interceptor.js';
import { ConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DashboardsModule } from './modules/dashboards/dashboards.module.js';
import { LeadershipModule } from './modules/leadership/leadership.module.js';
import { AssignmentsModule } from './modules/assignments/assignments.module.js';
import { EvaluationsModule } from './modules/evaluations/evaluations.module.js';
import { MedicalModule } from './modules/medical/medical.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PedagogyModule } from './modules/pedagogy/pedagogy.module.js';
import { ProgrammesModule } from './modules/programmes/programmes.module.js';
import { ProgressionModule } from './modules/progression/progression.module.js';
import { PathwayModule } from './modules/pathway/pathway.module.js';
import { LearningModule } from './modules/learning/learning.module.js';
import { ReferenceModule } from './modules/reference/reference.module.js';
import { ScoutsModule } from './modules/scouts/scouts.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StorageModule } from './storage/storage.module.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    StorageModule,
    HealthModule,
    AuthModule,
    UsersModule,
    PedagogyModule,
    ProgressionModule,
    PathwayModule,
    LearningModule,
    LeadershipModule,
    ProgrammesModule,
    ScoutsModule,
    EvaluationsModule,
    AssignmentsModule,
    DashboardsModule,
    AuditModule,
    MedicalModule,
    NotificationsModule,
    ReferenceModule,
  ],
  /** Écritures rejouées par la file de synchronisation des appareils (D110). */
  providers: [{ provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor }],
})
export class AppModule {}
