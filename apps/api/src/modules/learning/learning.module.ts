import { Module } from '@nestjs/common';
import { NotebookService } from './notebook.service.js';
import { PracticeController } from './practice.controller.js';
import { PracticeService } from './practice.service.js';

/**
 * Apprentissage du routier (D194–D209) : entraînement tiré des leçons publiées, résultats recorrigés
 * par le serveur, XP et badges (sans effet officiel), lectures, révisions et carnet personnel.
 */
@Module({
  controllers: [PracticeController],
  providers: [PracticeService, NotebookService],
})
export class LearningModule {}
