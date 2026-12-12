import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AssignmentBatchPreview,
  assignmentBatchInputSchema,
  assignmentBatchPreviewInputSchema,
  assignmentBatchPreviewSchema,
  type AssignmentBatchResult,
  assignmentBatchResultSchema,
  type AssignmentDetail,
  assignmentDetailSchema,
  type AssignmentList,
  assignmentListSchema,
  cancelAssignmentInputSchema,
  changeAssignmentDueInputSchema,
  createAssignmentInputSchema,
  type MyAssignments,
  myAssignmentsSchema,
} from '@tesla/shared';
import { type Actor } from '../../common/actor.js';
import { openApiSchema } from '../../common/openapi.js';
import { CurrentActor } from '../auth/auth.decorators.js';
import { AssignmentsService } from './assignments.service.js';

/** Travaux attribués (D224) : gestion et suivi par le responsable plein en fonction. */
@ApiTags('Travaux attribués')
@ApiCookieAuth()
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Travaux attribués (ouverts ou tous), échéance la plus proche d’abord' })
  @ApiOkResponse({ schema: openApiSchema(assignmentListSchema) })
  list(@CurrentActor() actor: Actor, @Query() query: unknown): Promise<AssignmentList> {
    return this.assignments.list(actor, query);
  }

  @Post()
  @ApiOperation({
    summary: 'Attribuer une leçon et un questionnaire publiés avec une date limite de remise',
    description: 'Aucune tentative créée ; éligibilité existante vérifiée ; jamais une dérogation.',
  })
  @ApiBody({ schema: openApiSchema(createAssignmentInputSchema, 'input') })
  @ApiOkResponse({ schema: openApiSchema(assignmentDetailSchema) })
  @ApiConflictResponse({ description: 'ASSIGNMENT_ALREADY_OPEN, ASSIGNMENT_ATTEMPT_OPEN' })
  create(@CurrentActor() actor: Actor, @Body() body: unknown): Promise<AssignmentDetail> {
    return this.assignments.create(actor, body);
  }

  @Post('batch/preview')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Vérifier une attribution (routiers × travaux) avant confirmation, sans écriture',
    description:
      'Contenus publiés seulement ; pour chaque routier et chaque travail : éligible ou bloqué, avec le motif.',
  })
  @ApiBody({ schema: openApiSchema(assignmentBatchPreviewInputSchema, 'input') })
  @ApiOkResponse({ schema: openApiSchema(assignmentBatchPreviewSchema) })
  preview(@CurrentActor() actor: Actor, @Body() body: unknown): Promise<AssignmentBatchPreview> {
    return this.assignments.previewBatch(actor, body);
  }

  @Post('batch')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Attribuer une ou plusieurs leçons à un ou plusieurs routiers (D227)',
    description:
      'Un travail individuel par routier et par questionnaire, chacun dans sa transaction ; résultat détaillé (créé, déjà créé par cette demande, bloqué). Rejouable sans doublon (requestId).',
  })
  @ApiBody({ schema: openApiSchema(assignmentBatchInputSchema, 'input') })
  @ApiOkResponse({ schema: openApiSchema(assignmentBatchResultSchema) })
  @ApiConflictResponse({ description: 'ASSIGNMENT_CONTENT_CHANGED' })
  createBatch(@CurrentActor() actor: Actor, @Body() body: unknown): Promise<AssignmentBatchResult> {
    return this.assignments.createBatch(actor, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’un travail et son historique' })
  @ApiOkResponse({ schema: openApiSchema(assignmentDetailSchema) })
  detail(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<AssignmentDetail> {
    return this.assignments.detail(actor, id);
  }

  @Post(':id/due')
  @HttpCode(200)
  @ApiOperation({ summary: 'Modifier (prolonger) l’échéance, historisé' })
  @ApiBody({ schema: openApiSchema(changeAssignmentDueInputSchema, 'input') })
  @ApiOkResponse({ schema: openApiSchema(assignmentDetailSchema) })
  @ApiConflictResponse({ description: 'ASSIGNMENT_CHANGED' })
  changeDue(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<AssignmentDetail> {
    return this.assignments.changeDue(actor, id, body);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Annuler un travail (motif obligatoire)' })
  @ApiBody({ schema: openApiSchema(cancelAssignmentInputSchema, 'input') })
  @ApiOkResponse({ schema: openApiSchema(assignmentDetailSchema) })
  @ApiConflictResponse({ description: 'ASSIGNMENT_CHANGED' })
  cancel(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ): Promise<AssignmentDetail> {
    return this.assignments.cancel(actor, id, body);
  }
}

/** Travaux du routier connecté (D224), et de lui seul. */
@ApiTags('Travaux attribués')
@ApiCookieAuth()
@Controller('me/assignments')
export class MyAssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-cache')
  @ApiOperation({ summary: 'Mes travaux attribués (échéance la plus proche d’abord)' })
  @ApiOkResponse({ schema: openApiSchema(myAssignmentsSchema) })
  mine(@CurrentActor() actor: Actor): Promise<MyAssignments> {
    return this.assignments.mine(actor);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Remettre la copie conservée sur le serveur (après prolongation d’une échéance)',
  })
  @ApiOkResponse({ schema: openApiSchema(myAssignmentsSchema) })
  @ApiConflictResponse({ description: 'ASSIGNMENT_DEADLINE_PASSED, ASSIGNMENT_CHANGED' })
  submit(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<MyAssignments> {
    return this.assignments.submitHeld(actor, id);
  }
}
