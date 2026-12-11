# Documentation — Nikola Tesla Académie

Point d'entrée de la documentation. Les règles de travail des agents sont dans `CLAUDE.md`, `AGENTS.md` et `.claude/rules/`.

## Organisation

| Dossier | Contenu | Mise à jour |
| --- | --- | --- |
| `docs/` (racine) | Références vivantes : architecture, règles métier, décisions, état d'implémentation, base, API, hors ligne, référentiel pédagogique | à chaque changement concerné |
| [FEATURES/](FEATURES/) | Une fiche par fonctionnalité : règles, API, écrans, tests, points à valider | à chaque évolution de la fonctionnalité |
| [operations/](operations/) | Exploitation : déploiement, sauvegardes, stockage R2, livraison, migration OVH | à chaque changement d'infrastructure |
| [guides/](guides/) | Guides destinés aux utilisateurs | quand l'écran change |
| [architecture/](architecture/) | Notes de conception technique et design system | quand la conception change |
| [audits/](audits/) | Audits, recettes et rapports **datés** (figés, jamais réécrits) | ajout seulement |
| [chantiers/](chantiers/) | Suivi des chantiers et plans de lots (historique) | pendant le chantier, puis figés |
| [prompts/](prompts/) | Cahiers des charges reçus | ajout seulement |
| `sources/` | Documents sources de la communauté (PDF, textes) | ajout seulement |

## Références vivantes

- [ARCHITECTURE.md](ARCHITECTURE.md) — paquets, dossiers, flux principaux.
- [BUSINESS_RULES.md](BUSINESS_RULES.md) — règles métier.
- [DECISIONS.md](DECISIONS.md) — décisions numérotées (D1…), avec motif.
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) — avancement, à lire avant toute modification.
- [REFERENTIEL_PEDAGOGIQUE.md](REFERENTIEL_PEDAGOGIQUE.md) — étapes, âges, traçabilité des règles.
- [DATABASE.md](DATABASE.md), [API.md](API.md), [OFFLINE_FIRST.md](OFFLINE_FIRST.md).
- [USER_JOURNEYS.md](USER_JOURNEYS.md), [TEST_PLAN.md](TEST_PLAN.md), [ROADMAP.md](ROADMAP.md), [AI_GOVERNANCE.md](AI_GOVERNANCE.md).
- [CATALOGUE_PEDAGOGIQUE_INITIAL.md](CATALOGUE_PEDAGOGIQUE_INITIAL.md), [SEEDS_PEDAGOGIQUES.md](SEEDS_PEDAGOGIQUES.md).

## Fonctionnalités

| Domaine | Fiches |
| --- | --- |
| Accès et encadrement | [NAVIGATION_ET_PERMISSIONS](FEATURES/NAVIGATION_ET_PERMISSIONS.md), [ENCADREMENT](FEATURES/ENCADREMENT.md) |
| Routiers et suivi | [ROUTIERS_EQUIPES](FEATURES/ROUTIERS_EQUIPES.md), [MEDICAL_RECORDS](FEATURES/MEDICAL_RECORDS.md), [TRAVAUX_ATTRIBUES](FEATURES/TRAVAUX_ATTRIBUES.md) |
| Modules | [MODULES_PEDAGOGIQUES](FEATURES/MODULES_PEDAGOGIQUES.md), [MODULES_MANAGEMENT_V2](FEATURES/MODULES_MANAGEMENT_V2.md), [WORKFLOW_PUBLICATION](FEATURES/WORKFLOW_PUBLICATION.md), [REFERENTIEL_SCOUT](FEATURES/REFERENTIEL_SCOUT.md), [EXPERIENCE_IMMERSIVE](FEATURES/EXPERIENCE_IMMERSIVE.md) |
| Évaluations | [EVALUATIONS](FEATURES/EVALUATIONS.md), [EVALUATION_WORKFLOW](FEATURES/EVALUATION_WORKFLOW.md), [PAPER_EVALUATIONS](FEATURES/PAPER_EVALUATIONS.md), [QUIZ_ENGINE](FEATURES/QUIZ_ENGINE.md) |
| Progression | [PROGRESSION](FEATURES/PROGRESSION.md), [PROGRESSION_PAR_AGE](FEATURES/PROGRESSION_PAR_AGE.md), [RATTRAPAGE](FEATURES/RATTRAPAGE.md), [PARCOURS_ANTERIEUR](FEATURES/PARCOURS_ANTERIEUR.md), [COMPETENCES](FEATURES/COMPETENCES.md) |
| Vie de la communauté | [PROGRAMME_ANNUEL](FEATURES/PROGRAMME_ANNUEL.md), [IMPORT_PROGRAMME_EXCEL](FEATURES/IMPORT_PROGRAMME_EXCEL.md), [SUIVI_ACTIVITES](FEATURES/SUIVI_ACTIVITES.md), [DASHBOARDS](FEATURES/DASHBOARDS.md) |

## Règles de rangement

- Un nouveau document va dans le dossier de sa catégorie ; la racine ne reçoit qu'une référence vivante.
- Un audit ou un rapport porte sa date dans le titre ou le nom et n'est plus modifié ensuite ; ses conclusions vivantes passent dans `DECISIONS.md`, `BUSINESS_RULES.md` ou une fiche `FEATURES/`.
- Liens relatifs uniquement ; un déplacement met à jour tous les liens et mentions `docs/...` du dépôt.
