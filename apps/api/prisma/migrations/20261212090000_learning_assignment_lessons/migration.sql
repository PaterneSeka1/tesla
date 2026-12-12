-- AlterTable
ALTER TABLE "learning_assignments" ADD COLUMN     "request_id" UUID;

-- CreateTable
CREATE TABLE "learning_assignment_lessons" (
    "assignment_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "lesson_key" UUID NOT NULL,
    "lesson_title" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "learning_assignment_lessons_pkey" PRIMARY KEY ("assignment_id","lesson_key")
);

-- CreateIndex
CREATE INDEX "learning_assignment_lessons_lesson_key_idx" ON "learning_assignment_lessons"("lesson_key");

-- CreateIndex
CREATE INDEX "learning_assignment_lessons_lesson_id_idx" ON "learning_assignment_lessons"("lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "learning_assignments_request_key" ON "learning_assignments"("request_id", "scout_profile_id", "evaluation_id");

-- AddForeignKey
ALTER TABLE "learning_assignment_lessons" ADD CONSTRAINT "learning_assignment_lessons_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "learning_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_assignment_lessons" ADD CONSTRAINT "learning_assignment_lessons_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "module_lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reprise des travaux existants (D224) : leur leçon unique devient la première leçon du travail.
INSERT INTO "learning_assignment_lessons" ("assignment_id", "lesson_id", "lesson_key", "lesson_title", "position")
SELECT a."id", a."lesson_id", a."lesson_key", a."lesson_title", l."position"
FROM "learning_assignments" a
JOIN "module_lessons" l ON l."id" = a."lesson_id";

-- Leçons d'un travail : ajout seul (jamais modifiées ni retirées).
CREATE FUNCTION learning_assignment_lessons_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learning_assignment_lessons: ajout seul' USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER learning_assignment_lessons_guard
  BEFORE UPDATE OR DELETE ON learning_assignment_lessons
  FOR EACH ROW EXECUTE FUNCTION learning_assignment_lessons_guard();

-- La demande d'origine d'un travail est immuable (idempotence des attributions collectives).
CREATE FUNCTION learning_assignments_request_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.request_id IS DISTINCT FROM OLD.request_id THEN
    RAISE EXCEPTION 'learning_assignments: demande d''origine immuable' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER learning_assignments_request_guard
  BEFORE UPDATE ON learning_assignments
  FOR EACH ROW EXECUTE FUNCTION learning_assignments_request_guard();
