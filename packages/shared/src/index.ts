// Point d'entrée unique de @tesla/shared : les applications n'importent jamais un fichier interne.

// Socle : erreurs, rôles, permissions, session, fichiers, notifications, hors ligne.
export * from './core/api.js';
export * from './core/roles.js';
export * from './core/permissions.js';
export * from './core/auth.js';
export * from './core/files.js';
export * from './core/notifications.js';
export * from './core/offline.js';

// Comptes, profil, fiche médicale, encadrement.
export * from './accounts/accounts.js';
export * from './accounts/profile.js';
export * from './accounts/medical.js';
export * from './accounts/leadership.js';

// Fiches routiers, équipes, observations.
export * from './scouts/scouts.js';
export * from './scouts/observations.js';

// Modules, contenu des leçons, Entreprise, référentiel scout.
export * from './modules/modules.js';
export * from './modules/lesson-content.js';
export * from './modules/entreprise.js';
export * from './modules/reference.js';
export * from './modules/ceremony.js';
export * from './modules/lyrics.js';

// Apprentissage : entraînement, banque, journal, carnet, travaux attribués.
export * from './learning/practice.js';
export * from './learning/practice-bank.js';
export * from './learning/learning.js';
export * from './learning/notebook.js';
export * from './learning/assignments.js';

// Évaluations : questionnaires, passation, résultats, correction.
export * from './evaluations/evaluations.js';
export * from './evaluations/evaluation-authoring.js';
export * from './evaluations/evaluation-results.js';
export * from './evaluations/grading.js';

// Progression : étapes, âge, parcours, exceptions, parcours antérieur, indicateurs.
export * from './progression/progression.js';
export * from './progression/age-progression.js';
export * from './progression/pathway.js';
export * from './progression/stage-override.js';
export * from './progression/prior-stages.js';
export * from './progression/dashboards.js';

// Programme annuel et import.
export * from './programmes/programmes.js';
export * from './programmes/programme-import.js';
