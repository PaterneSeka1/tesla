---
paths:
  - "apps/api/src/**"
  - "apps/api/test/**"
---
# Règles backend (apps/api)

## Modules NestJS
- Un dossier par domaine dans `src/modules/<domaine>/` : `<domaine>.module.ts`, un ou plusieurs `*.controller.ts` et `*.service.ts`, fonctions pures dans des fichiers dédiés (`*-common.ts`, calculs testés à part). Pas de dossier `dto/` : les entrées sont validées par les schémas Zod de `@tesla/shared`.
- Modules existants (les compléter plutôt que d'en créer un doublon) : `auth`, `users`, `leadership`, `scouts`, `pedagogy` (rédaction, approbation, publication, bibliothèque, fichiers, PDF des modules), `learning` (entraînement, récompenses, carnet), `reference`, `evaluations` (questionnaires, passation en ligne, hors ligne et papier, corrections, dérogations, résultats), `assignments` (travaux attribués, D224), `pathway` (étape selon l'âge, exceptions de secours, rattrapages et verrou, parcours antérieur, appartenance), `progression` (historique des étapes, compétences, propositions et validations, études), `programmes`, `dashboards`, `notifications`, `medical`. `audit` n'a aucune route : chaque service écrit `audit_logs` dans sa transaction par `recordAudit(tx, entrée)` (`src/modules/audit/audit-log.ts`), jamais par `auditLog.create` direct.
- Socle transverse dans `src/common/` (erreurs, CSRF, idempotence, `Actor`, permissions, validation, OpenAPI, PDF), `src/storage/` (stockage objet), `src/jobs/` (traitement quotidien et scripts).
- ESM : imports relatifs avec extension `.js`.

## Contrôleurs légers, services métier
- Contrôleur : routage, décorateurs Swagger, validation d'entrée, appel d'un service. Aucune logique métier.
- Service : règles métier, accès Prisma, transactions, écriture du journal d'audit.

## Validation des entrées
- Schémas Zod dans `@tesla/shared` (réutilisés par le web), appliqués par `parseInput(schema, input)` (`src/common/validation.ts`) ; identifiants par `ParseUUIDPipe` ou `parseId`. Aucune entrée utilisée sans validation.
- Configuration : `src/config/env.ts` (Zod). Toute nouvelle variable y est déclarée et ajoutée à `.env.example`.

## Erreurs
- Format homogène produit par `AllExceptionsFilter` : `{ statusCode, code, message, path, timestamp }`.
- Erreur métier : `throw new XxxException({ code: 'CODE_STABLE', message: 'Message affichable en français.' })`.
- Ne jamais renvoyer de stack, de requête SQL ou de détail interne.

## Autorisation
- Côté serveur, systématique : `assertCan(actor, permission)` (`src/common/permissions.ts`, matrice `packages/shared/src/core/permissions.ts`) **et** périmètre (propriétaire, statut de la ressource). Jamais de test direct de `role` ou `leaderFunction`.
- Décision officielle du plein en fonction : revérifier l'autorité dans la transaction avec `assertCanAtWrite(tx, actor, permission)` (`src/modules/auth/write-authority.ts`).
- Les actions sensibles (approbation, déblocage, validation d'acquis) écrivent un `AuditLog` dans la même transaction (`recordAudit`), sans donnée sensible dans `metadata`.

## Tests
- Vitest. Unitaires `*.spec.ts` à côté du code ; e2e `test/*.e2e-spec.ts` via `configureApp` + Supertest.
- Tester au minimum : cas nominal, refus d'autorisation, entrée invalide.
- Contraintes SQL, triggers et concurrence : tests d'intégration `test/*.int-spec.ts` sur base réelle (`npm run test:int`, `TEST_DATABASE_URL` vers une base `*_test`).

## Écritures rejouables (offline-first, D110)
- `IdempotencyInterceptor` (global) traite `x-tesla-operation-id` : ne rien dupliquer dans les services.
- Une écriture différable accepte une version de référence facultative (`expectedUpdatedAt`, révision, `expectedStatus`…) et répond `409` avec un code stable en cas de changement, sans écraser.
