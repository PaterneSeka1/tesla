# AGENTS.md — règles communes aux agents (Codex, Claude Code, autres)

Ce dépôt est **Nikola Tesla Académie** : monorepo npm workspaces (Next.js + NestJS + Prisma/PostgreSQL). La référence complète est [CLAUDE.md](CLAUDE.md) ; ce fichier n'en reprend que l'essentiel.

## Règles impératives
- Lire [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) avant de travailler, puis uniquement les fichiers du module concerné.
- Ne pas committer, pousser, déployer ni modifier SCOUT-NDPST sans demande explicite.
- Aucune API d'intelligence artificielle dans l'application.
- Aucune règle pédagogique inventée : publication après approbation du responsable, validation des acquis exclusivement humaine (voir [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md)).
- Le profil routier (`ScoutProfile`) existe sans compte ; toute donnée pédagogique le référence. Ne jamais créer de second profil lors du rattachement d'un compte.
- Matricule : chaîne facultative, unique, normalisée, jamais générée. Code de tentative `NT-AAAA-NNNNNN` : émis côté serveur uniquement, immuable, jamais réutilisé, jamais traité comme un secret.
- L'étape d'un routier est calculée par l'API selon l'âge (D173) : jamais saisie, jamais modifiée par une tentative ni par une personne. Données administratives (nom, matricule, dates) : administrateur ou plein en fonction, correction motivée et journalisée ; seul le responsable valide les acquis.
- Modules : un chef rédige et soumet, seul le responsable approuve et publie ; une version hors brouillon n'est jamais modifiée (nouvelle version) ; contenu des leçons en JSON validé par `lessonDocumentSchema`, rendu sans `dangerouslySetInnerHTML`.
- Évaluations : même workflow que les modules ; le corrigé (`isCorrect`, barèmes, critères) n'est jamais envoyé au routier ni imprimé sur sa feuille ; aucune correction automatique du texte libre ; un score ne valide jamais une étape.
- Tests d'intégration sur base dédiée `*_test` uniquement (`npm run test:int -w @tesla/api`) ; jamais `migrate reset` ni `db push` sur une base contenant des données.
- Aucun secret, mot de passe ou donnée réelle dans le dépôt (comptes de démonstration : mot de passe fourni par `DEMO_ACCOUNT_PASSWORD` dans le `.env` local).
- Navigation : aucun écran de choix d'espace ; menu et accès par chemin déclarés dans `apps/web/src/lib/navigation.ts` (le responsable cumule les permissions des chefs).
- Toute route API exige une session (sauf `@Public()`) et vérifie les permissions dans le service ; toute écriture web passe par `apiSend` (en-tête anti-CSRF).
- Ne jamais présenter une simulation comme une fonctionnalité réelle ni un test non exécuté comme réussi.

## Structure
- `apps/web/src` : `app/` (routes), `components/<domaine>/`, `hooks/`, `lib/{api,offline,learning,modules}` ; `apps/api/src/modules/<domaine>/` ; `packages/shared/src/<domaine>/` exposé par `index.ts` seulement.
- Documentation : index et règles de rangement dans [docs/README.md](docs/README.md) ; architecture dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Fiche médicale : titulaire seul, sauf lecture seule par le plein en fonction (D225) ; jamais hors ligne.

## Vérifications avant livraison
```bash
npm run lint && npm run typecheck && npm run test && npm run build
```

## Règles détaillées
| Domaine | Fichier |
| --- | --- |
| Frontend | [.claude/rules/frontend.md](.claude/rules/frontend.md) |
| Backend | [.claude/rules/backend.md](.claude/rules/backend.md) |
| Base de données | [.claude/rules/database.md](.claude/rules/database.md) |
| Pédagogie | [.claude/rules/pedagogy.md](.claude/rules/pedagogy.md) |
| Usage de l'IA | [.claude/rules/ai-usage.md](.claude/rules/ai-usage.md) |
