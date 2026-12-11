import { Module } from '@nestjs/common';
import {
  MedicalDirectoryController,
  MedicalRecordsController,
} from './medical-records.controller.js';
import { MedicalRecordsService } from './medical-records.service.js';

/**
 * Fiches médicales (D135–D137, D191), séparées des permissions pédagogiques ; consultation des
 * routiers et des chefs par le responsable plein en fonction (D225).
 */
@Module({
  controllers: [MedicalRecordsController, MedicalDirectoryController],
  providers: [MedicalRecordsService],
})
export class MedicalModule {}
