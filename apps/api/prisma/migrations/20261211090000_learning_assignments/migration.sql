-- Travaux attribués (D224) et consultation médicale du plein (D225, aucune table).
-- Migration additive : aucune table ni colonne existante modifiée ou supprimée.
-- CreateEnum
CREATE TYPE "LearningAssignmentStatus" AS ENUM ('ACTIVE', 'REMISE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "LearningAssignmentEventKind" AS ENUM ('CREEE', 'ECHEANCE_MODIFIEE', 'ANNULEE', 'DEMARREE', 'REMISE', 'REMISE_PAPIER', 'REMISE_HORS_DELAI');

-- CreateEnum
CREATE TYPE "LearningAssignmentChannel" AS ENUM ('EN_LIGNE', 'HORS_LIGNE', 'PAPIER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationKind" ADD VALUE 'TRAVAIL_ATTRIBUE';
ALTER TYPE "NotificationKind" ADD VALUE 'TRAVAIL_ECHEANCE_MODIFIEE';
ALTER TYPE "NotificationKind" ADD VALUE 'TRAVAIL_ANNULE';
ALTER TYPE "NotificationKind" ADD VALUE 'TRAVAIL_RAPPEL';

-- CreateTable
CREATE TABLE "learning_assignments" (
    "id" UUID NOT NULL,
    "scout_profile_id" UUID NOT NULL,
    "module_id" UUID NOT NULL,
    "module_version_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "lesson_key" UUID NOT NULL,
    "lesson_title" TEXT NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "evaluation_version_id" UUID NOT NULL,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "instructions" TEXT,
    "status" "LearningAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "attempt_id" UUID,
    "submitted_at" TIMESTAMPTZ(3),
    "submission_channel" "LearningAssignmentChannel",
    "closed_at" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "assigned_by_id" UUID NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "learning_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_assignment_events" (
    "id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "kind" "LearningAssignmentEventKind" NOT NULL,
    "actor_id" UUID,
    "from_due_at" TIMESTAMPTZ(3),
    "to_due_at" TIMESTAMPTZ(3),
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_assignment_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "learning_assignments_attempt_id_key" ON "learning_assignments"("attempt_id");

-- CreateIndex
CREATE INDEX "learning_assignments_scout_profile_id_due_at_idx" ON "learning_assignments"("scout_profile_id", "due_at");

-- CreateIndex
CREATE INDEX "learning_assignments_status_due_at_idx" ON "learning_assignments"("status", "due_at");

-- CreateIndex
CREATE INDEX "learning_assignments_module_id_idx" ON "learning_assignments"("module_id");

-- CreateIndex
CREATE INDEX "learning_assignments_module_version_id_idx" ON "learning_assignments"("module_version_id");

-- CreateIndex
CREATE INDEX "learning_assignments_lesson_id_idx" ON "learning_assignments"("lesson_id");

-- CreateIndex
CREATE INDEX "learning_assignments_evaluation_version_id_evaluation_id_idx" ON "learning_assignments"("evaluation_version_id", "evaluation_id");

-- CreateIndex
CREATE INDEX "learning_assignments_assigned_by_id_idx" ON "learning_assignments"("assigned_by_id");

-- CreateIndex
CREATE INDEX "learning_assignments_cancelled_by_id_idx" ON "learning_assignments"("cancelled_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "learning_assignments_one_open_per_scout" ON "learning_assignments"("scout_profile_id", "evaluation_id") WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "learning_assignment_events_assignment_id_created_at_idx" ON "learning_assignment_events"("assignment_id", "created_at");

-- CreateIndex
CREATE INDEX "learning_assignment_events_actor_id_idx" ON "learning_assignment_events"("actor_id");

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_scout_profile_id_fkey" FOREIGN KEY ("scout_profile_id") REFERENCES "scout_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "pedagogical_modules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_module_version_id_fkey" FOREIGN KEY ("module_version_id") REFERENCES "module_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "module_lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_evaluation_version_id_evaluation_id_fkey" FOREIGN KEY ("evaluation_version_id", "evaluation_id") REFERENCES "evaluation_versions"("id", "evaluation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "evaluation_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignment_events" ADD CONSTRAINT "learning_assignment_events_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "learning_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignment_events" ADD CONSTRAINT "learning_assignment_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Historique en ajout seul.
CREATE FUNCTION learning_assignment_events_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learning_assignment_events: ajout seul' USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER learning_assignment_events_guard
  BEFORE UPDATE OR DELETE ON learning_assignment_events
  FOR EACH ROW EXECUTE FUNCTION learning_assignment_events_guard();

-- Travail attribué : jamais supprimé ; destinataire, contenu de référence et auteur immuables ;
-- une tentative liée ne se remplace que si la précédente est annulée (bascule papier, rejet).
CREATE FUNCTION learning_assignments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'learning_assignments: suppression interdite' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.scout_profile_id <> OLD.scout_profile_id
     OR NEW.module_id <> OLD.module_id
     OR NEW.module_version_id <> OLD.module_version_id
     OR NEW.lesson_id <> OLD.lesson_id
     OR NEW.lesson_key <> OLD.lesson_key
     OR NEW.evaluation_id <> OLD.evaluation_id
     OR NEW.evaluation_version_id <> OLD.evaluation_version_id
     OR NEW.assigned_by_id <> OLD.assigned_by_id
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'learning_assignments: référence immuable' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.closed_at IS NOT NULL AND (NEW.closed_at IS NULL OR NEW.status <> OLD.status) THEN
    RAISE EXCEPTION 'learning_assignments: travail clos' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER learning_assignments_guard
  BEFORE UPDATE OR DELETE ON learning_assignments
  FOR EACH ROW EXECUTE FUNCTION learning_assignments_guard();

-- Cohérence statut / clôture.
ALTER TABLE learning_assignments ADD CONSTRAINT learning_assignments_closed_check CHECK (
  (status = 'ACTIVE' AND closed_at IS NULL)
  OR (status = 'REMISE' AND closed_at IS NOT NULL AND submitted_at IS NOT NULL)
  OR (status = 'ANNULEE' AND closed_at IS NOT NULL AND cancelled_at IS NOT NULL)
);
