/**
 * Accueil des apprenants (D199) : une seule aventure principale et au plus une suggestion,
 * choisies par des règles fixes et explicables (aucune IA, aucune suggestion de remplissage).
 *
 * Aventure principale, par priorité (D199, complétée par D223/D224) :
 * 1. travail attribué dont l'échéance tombe dans les 48 heures ;
 * 2. rattrapage dont l'échéance approche ou est dépassée (exigence officielle, D192) ;
 * 3. autre travail attribué en cours ;
 * 4. « Continuer ma révision » : leçon interrompue, ou la suivante non lue si elle est déjà lue ;
 * 5. rattrapage en cours sans alerte ;
 * 6. premier module recommandé pour l'étape ;
 * 7. exploration de la bibliothèque.
 * Lire une leçon ne vaut jamais maîtrise : la reprise oriente, elle ne valide rien.
 * Suggestion : notions à revoir aujourd'hui, sinon un défi court s'il existe du contenu.
 */
export interface HomeInput {
  catchUp: {
    active: boolean;
    deadline: 'PROCHE' | 'DEPASSEE' | null;
    stageName: string | null;
  } | null;
  lastReading: {
    slug: string;
    moduleTitle: string;
    lessonId: string;
    lessonTitle: string;
    position?: number;
    count?: number;
  } | null;
  recommended: { slug: string; title: string } | null;
  dueReviews: number;
  hasPractice: boolean;
  /** Travail attribué ouvert le plus proche de son échéance (ordre du serveur), s'il y en a. */
  assignment?: HomeAssignment | null;
  /** Leçons de la version publiée actuelle déjà lues (journal serveur). */
  readLessonIds?: readonly string[];
  /** Leçons du module de la dernière lecture, dans l'ordre (absent : inconnu, hors ligne). */
  moduleLessons?: readonly { id: string; title: string }[] | null;
}

export interface HomeAssignment {
  lessonTitle: string;
  moduleTitle: string;
  /** Échéance de remise (instant ISO) et son libellé court. */
  dueAt: string;
  dueLabel: string;
  href: string;
}

/** Fenêtre d'urgence d'un travail attribué à l'accueil (affichage seulement, même valeur que le rappel). */
export const ASSIGNMENT_URGENT_HOURS = 48;

/**
 * Leçon à reprendre : la dernière ouverte si elle n'est pas lue ; sinon la suivante non lue dans
 * l'ordre du module (en revenant au début) ; `null` si tout le module est lu.
 */
export function resumeLesson(
  last: { lessonId: string; lessonTitle: string; position?: number; count?: number },
  lessons: readonly { id: string; title: string }[] | null | undefined,
  read: readonly string[] | undefined,
): { id: string; title: string; position?: number; count?: number } | null {
  const done = new Set(read ?? []);
  const lastEntry = {
    id: last.lessonId,
    title: last.lessonTitle,
    position: last.position,
    count: last.count,
  };
  if (!done.has(last.lessonId) || !lessons?.length) return lastEntry;
  const start = lessons.findIndex((lesson) => lesson.id === last.lessonId);
  for (let step = 1; step <= lessons.length; step += 1) {
    const index = (Math.max(start, 0) + step) % lessons.length;
    const lesson = lessons[index]!;
    if (!done.has(lesson.id)) return { ...lesson, position: index + 1, count: lessons.length };
  }
  return null;
}

export interface Adventure {
  kind: 'assignment' | 'catchup' | 'resume' | 'start' | 'explore';
  eyebrow: string;
  title: string;
  detail: string | null;
  href: string;
  cta: string;
  urgent?: boolean;
}

export interface Suggestion {
  title: string;
  href: string;
}

export function nextAdventure(input: HomeInput, now: Date = new Date()): Adventure {
  const catchUp = input.catchUp?.active ? input.catchUp : null;
  const catchUpAdventure = (urgent: boolean): Adventure => ({
    kind: 'catchup',
    eyebrow:
      catchUp?.deadline === 'DEPASSEE'
        ? 'Échéance dépassée'
        : catchUp?.deadline === 'PROCHE'
          ? 'Échéance proche'
          : 'Rattrapage en cours',
    title: catchUp?.stageName ? `Rattrapage : ${catchUp.stageName}` : 'Rattrapage',
    detail: null,
    href: '/mes-rattrapages',
    cta: 'Voir mon rattrapage',
    urgent,
  });
  const assignment = input.assignment ?? null;
  const assignmentAdventure = (urgent: boolean): Adventure => ({
    kind: 'assignment',
    eyebrow: urgent ? 'Leçon à remettre bientôt' : 'Leçon à travailler',
    title: assignment!.lessonTitle,
    detail: `${assignment!.moduleTitle} · échéance : ${assignment!.dueLabel}`,
    href: assignment!.href,
    cta: 'Travailler cette leçon',
    urgent,
  });
  const urgentAssignment =
    !!assignment &&
    new Date(assignment.dueAt).getTime() - now.getTime() <= ASSIGNMENT_URGENT_HOURS * 3_600_000;
  if (urgentAssignment) return assignmentAdventure(true);
  if (catchUp?.deadline) return catchUpAdventure(true);
  if (assignment) return assignmentAdventure(false);
  const last = input.lastReading;
  const resume = last ? resumeLesson(last, input.moduleLessons, input.readLessonIds) : null;
  if (last && resume)
    return {
      kind: 'resume',
      eyebrow: 'Prêt à reprendre la Route ?',
      title: last.moduleTitle,
      detail:
        resume.position && resume.count
          ? `Halte ${resume.position} sur ${resume.count} · ${resume.title}`
          : resume.title,
      href: `/modules/${last.slug}/lecons/${resume.id}`,
      cta: 'Continuer ma révision',
    };
  if (catchUp) return catchUpAdventure(false);
  if (input.recommended)
    return {
      kind: 'start',
      eyebrow: 'Prêt pour la suite de l’aventure ?',
      title: input.recommended.title,
      detail: null,
      href: `/modules/${input.recommended.slug}`,
      cta: 'Commencer',
    };
  return {
    kind: 'explore',
    eyebrow: 'Prêt pour la suite de l’aventure ?',
    title: 'Choisissez une destination',
    detail: null,
    href: '/modules',
    cta: 'Explorer les cours',
  };
}

export function homeSuggestion(input: HomeInput): Suggestion | null {
  if (input.dueReviews > 0)
    return {
      title:
        input.dueReviews === 1
          ? '1 notion à revoir aujourd’hui'
          : `${input.dueReviews} notions à revoir aujourd’hui`,
      href: '/defis/revisions',
    };
  if (input.hasPractice) return { title: 'Un défi de 2 minutes ?', href: '/defis/express' };
  return null;
}
