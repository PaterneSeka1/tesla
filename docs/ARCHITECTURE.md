# Architecture

État actuel du dépôt. L'historique des choix figure dans [DECISIONS.md](DECISIONS.md) ; l'avancement dans [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Vue d'ensemble

```
Navigateur / PWA ──HTTPS──► apps/web (Next.js 16, App Router)
        │                        │
        └──── fetch JSON ───────►│ apps/api (NestJS 12)  /api/v1
                                 │        │ Prisma 7 + @prisma/adapter-pg
                                 │        ▼
                                 │   PostgreSQL 18      stockage objet R2 (fichiers)
packages/shared ◄── importé par web et api (schémas Zod, constantes, calculs purs)
packages/config ◄── tsconfig de base, configuration ESLint
```

Production (D167) : web servi par Vercel, API en même origine (`/api/v1`) ; API, PostgreSQL et sauvegardes sur le VPS OVHcloud derrière Nginx. Le mode `WEB_HOSTING=ovh` (web aussi sur le VPS, Vercel réduit à un proxy, D187) est préparé, pas déployé. Voir [operations/DEPLOYMENT_VERCEL_OVH.md](operations/DEPLOYMENT_VERCEL_OVH.md). En développement, le navigateur appelle directement l'API (CORS restreint).

## Paquets

| Paquet | Rôle | Sortie |
| --- | --- | --- |
| `apps/web` (`@tesla/web`) | Application unique (PWA) : pages, composants, client d'API, hors ligne | `.next/` |
| `apps/api` (`@tesla/api`) | API REST, autorisation, transactions, audit, PDF, traitements quotidiens | `dist/` |
| `packages/shared` (`@tesla/shared`) | Contrats d'API (Zod), constantes métier, matrice des permissions, calculs purs (âge, échéances, correction objective) | `dist/` (ESM + `.d.ts`) |
| `packages/config` (`@tesla/config`) | `tsconfig.base.json`, configuration ESLint | sources |

`@tesla/shared` est compilé (`npm run build:shared`) car l'API exécute du JavaScript ESM ; les scripts racine `dev`, `typecheck` et `test` le compilent. Tout passe par `src/index.ts` : les applications importent toujours `@tesla/shared`, jamais un fichier interne.

## API (`apps/api/src`)

| Dossier | Contenu |
| --- | --- |
| `config/` | Variables d'environnement validées (Zod), chargement du `.env` racine |
| `prisma/` | `PrismaService` ; schéma et migrations dans `apps/api/prisma/` |
| `common/` | Filtre d'erreurs, CSRF, en-têtes de sécurité, journal des requêtes, idempotence (`x-tesla-operation-id`), `Actor`, `assertCan` / `assertCanAtWrite`, validation Zod, OpenAPI, outils PDF et ZIP |
| `storage/` | Stockage objet privé (R2 / S3, mémoire en test), signatures de fichiers |
| `health/` | `GET /api/v1/health` |
| `jobs/` | Traitement quotidien idempotent (`daily.ts`), création de l'administrateur, diagnostic des étapes |
| `modules/auth` | Sessions opaques, garde globale (`@Public()`, `@CurrentActor()`), limitation des tentatives |
| `modules/users` | Comptes, invitations, mot de passe, appareils hors ligne |
| `modules/leadership` | Fonctions d'encadrement (plein, adjoint, assistants), désignées par l'administrateur |
| `modules/scouts` | Fiches routiers et adultes, équipes et affectations, observations |
| `modules/pedagogy` | Modules : rédaction, approbation, publication, bibliothèque, fichiers, PDF |
| `modules/learning` | Entraînement tiré des leçons publiées, XP et badges (sans effet officiel), lectures, révisions, carnet |
| `modules/reference` | Référentiel scout (rubriques de modules) |
| `modules/evaluations` | Questionnaires (rédaction, publication), passation en ligne, hors ligne et papier, correction, examen, dérogations, résultats |
| `modules/assignments` | Travaux attribués par le plein (D224), rappels |
| `modules/pathway` | Étape selon l'âge (`computed-stage.ts`), exceptions de secours, rattrapages et verrou (`catch-up-lock.ts`), parcours antérieur, appartenance à la branche, annonces |
| `modules/progression` | Historique des étapes, compétences, propositions et validations officielles, études |
| `modules/programmes` | Programme annuel (import Excel / Markdown), activités, présences |
| `modules/dashboards` | Indicateurs et tableaux de bord |
| `modules/notifications` | Notifications internes |
| `modules/medical` | Fiche médicale chiffrée du titulaire ; lecture seule par le plein en fonction (D225) |
| `modules/audit` | Aucune route : `recordAudit(tx, entrée)` (`audit-log.ts`), point d'écriture unique du journal `audit_logs`, appelé par chaque service dans sa transaction |

Règles : contrôleurs légers, logique dans les services, autorisation par `assertCan` puis revérification en transaction pour les décisions officielles, audit dans la même transaction. Voir `.claude/rules/backend.md`.

## Web (`apps/web/src`)

| Dossier | Contenu |
| --- | --- |
| `app/` | Pages publiques (`/`, `/connexion`, `/activation`, `/inscription`, mot de passe, `/hors-ligne`) et pages connectées dans `(espaces)/`, dont le `layout.tsx` unique monte `DashboardShell` |
| `app/(espaces)/` | Parcours personnel (`/accueil`, `/modules`, `/referentiel`, `/evaluations`, `/defis`, `/carnet`, `/progression`, `/mes-*`), encadrement (`/encadrement/*` : rédaction, corrections, distribution), décisions et gestion (`/administration/*`), `/compte`, `/appareil`, `/communaute` |
| `proxy.ts` | Contrôle optimiste du cookie de session ; relais `/api` en même origine |
| `components/ui/` | Primitives shadcn/ui |
| `components/` (racine) | Composants transverses : en-têtes, formulaires, états de chargement et d'erreur, pagination, dialogues, `Providers` |
| `components/<domaine>/` | Composants par domaine (`home`, `modules`, `evaluations`, `practice`, `games`, `expeditions`, `pathway`, `progression`, `activities`, `accounts`, `reference`, `offline`, `pwa`, `assignments`…) |
| `hooks/` | Hooks React génériques (alias shadcn `@/hooks`) : focus modal, valeur différée |
| `lib/learning/` | Logique pure de l'apprenant, testée : accueil, expéditions, jeux et parties, envoi des résultats, position de lecture |
| `lib/modules/` | Logique de la rédaction et de la bibliothèque : brouillons de leçons, filtres de liste, contrôle avant soumission, médias du référentiel |
| `lib/` (racine) | Socle : `env`, `navigation`, `site`, `format`, `calendar`, préférences, retours haptiques, installation PWA, `utils` (shadcn) |
| `lib/api/` | `apiFetch` / `apiSend` (client typé, CSRF, erreurs normalisées, copie locale) et `queryOptions` par domaine |
| `lib/offline/` | Coffre chiffré IndexedDB, dépôt de lecture, file d'opérations, préparation de l'appareil, copies d'évaluation. Voir [OFFLINE_FIRST.md](OFFLINE_FIRST.md) |
| `lib/navigation.ts` | Menu unique et accès par chemin selon les permissions effectives. Voir [FEATURES/NAVIGATION_ET_PERMISSIONS.md](FEATURES/NAVIGATION_ET_PERMISSIONS.md) |
| `public/sw.js` | Service worker (production) |

## Authentification et autorisation

```
Navigateur ── POST /auth/login (x-tesla-csrf) ──► AuthService : limiteur → Argon2id → session (hash du jeton)
           ◄── Set-Cookie tesla_session (httpOnly, SameSite=Lax, Secure en prod)
Navigateur ── requête (cookie) ──► SessionGuard : session valide ? compte actif ? → Actor (rôle + fonction en cours)
                                   → contrôleur → service : assertCan(actor, permission) → Prisma (+ audit)
Web : proxy.ts (cookie ?) → SessionGate (/auth/me → permissions) → menu et pages ; l'API reste l'autorité.
```

Rôles d'accès internes `ROUTIER`, `ADULTE`, `ENCADREMENT`, `ADMINISTRATEUR`, jamais affichés ; niveau `OFFICIEL` = responsable plein en fonction, recalculé à chaque requête. Matrice : `packages/shared/src/core/permissions.ts`.

## Modules pédagogiques et évaluations

```
Encadrement ── /editor/* (module.write) ──► rédaction : accès (auteur | collaborateur | plein) → verrou → révision → écriture + événement
Plein ── /admin/modules/* (module.review) ──► approbation, publication atomique (archive + publie + bascule du pointeur)
Tous ── /modules/* (module.read) ──► version publiée courante uniquement
PostgreSQL : triggers (contenu figé hors brouillon, transitions), index uniques partiels (une version de travail, une publiée)
```

Les questionnaires suivent le même circuit. Le contenu des leçons circule en JSON validé par `lessonDocumentSchema`, rendu en éléments React, jamais en HTML. Voir [FEATURES/WORKFLOW_PUBLICATION.md](FEATURES/WORKFLOW_PUBLICATION.md) et [FEATURES/EVALUATION_WORKFLOW.md](FEATURES/EVALUATION_WORKFLOW.md).

## Suivi hybride numérique / papier

Le profil routier (`ScoutProfile`) est le pivot : un routier sans compte est inscrit, affecté, évalué et suivi comme les autres. Les modes `EN_LIGNE`, `HORS_LIGNE` et `PAPIER` partagent les mêmes tables de tentatives, le même moteur de correction et le même historique ; le code `NT-AAAA-NNNNNN` est toujours émis par le serveur. PDF générés à la demande par pdfkit, sans stockage. Voir [FEATURES/PAPER_EVALUATIONS.md](FEATURES/PAPER_EVALUATIONS.md).

## Hors ligne

Un seul chemin réseau : `apiFetch` lit le réseau puis la copie chiffrée du compte ; `apiSend(…, offline)` met une écriture rejouable en file ; l'API rejoue de façon idempotente et revérifie les droits. Données sensibles (corrigés, fiches médicales, supervision) exclues. Voir [OFFLINE_FIRST.md](OFFLINE_FIRST.md).

## Configuration

Un seul `.env` à la racine (modèle `.env.example`), lu par Docker Compose, l'API, Prisma et Next.js ; les variables d'environnement déjà définies priment.

## Documentation

Index : [README.md](README.md).
