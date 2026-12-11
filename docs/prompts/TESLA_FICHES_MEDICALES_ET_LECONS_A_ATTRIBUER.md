# Tesla — prompt intégré : fiches médicales, leçons attribuées, révisions ordonnées et accessibilité

**Version 2 — 11 décembre 2026 — fuseau d’usage : `Africa/Abidjan`.**

Ce document remplace et complète le brief du 9 décembre. Il est autonome : transmettre son contenu à Claude Code ou Codex pour réaliser le développement. L’audit préparatoire est détaillé dans **AUDIT_TESLA_ACCESSIBILITE_PARCOURS_2026-12-11.md**. À ce stade, les fonctionnalités décrites ci-dessous restent à implémenter ; aucun fichier applicatif n’a été modifié pendant l’audit.

## 1. Mission et décisions validées

Tu interviens dans **Nikola Tesla Académie**, dépôt `PaterneSeka1/tesla`, application pédagogique de la communauté scoute Nikola Tesla. Réalise une évolution cohérente de l’application autour de quatre objectifs :

1. Le **plein en fonction** consulte les fiches médicales de tous les routiers et chefs du périmètre de la communauté.
2. Le plein attribue à un routier une **leçon précise**, un questionnaire publié et une **date limite de remise**.
3. Le routier peut **réviser dans l’ordre des leçons**, reprendre exactement son travail et garder l’accès libre aux autres leçons.
4. Les parcours restent **immersifs, simples et accessibles**, y compris au clavier, sur téléphone, avec un lecteur d’écran et avec les animations réduites.

### Décisions utilisateur à appliquer sans les redemander

| Sujet | Règle confirmée |
| --- | --- |
| Médical | Le plein voit les fiches médicales des routiers et des chefs. |
| Évaluation attribuée | Elle est accessible **dès l’attribution** et doit être remise avant la date limite. |
| Ordre pédagogique | **Parcours guidé dans l’ordre, avec accès libre aux autres leçons.** |
| Expérience | L’interface reste immersive et simple ; l’ordre et la reprise doivent être compréhensibles. |

L’ordre guide l’apprentissage. Il ne crée aucun verrou supplémentaire : ni lecture obligatoire de chaque écran, ni score d’entraînement, ni badge, ni XP ne conditionnent l’accès à une évaluation attribuée. Les règles existantes d’éligibilité officielle sont vérifiées et expliquées avant l’attribution ; aucune dérogation ne découle implicitement du nouveau parcours.

### Choix de mise en œuvre proposés par ce brief

Ces choix sont des recommandations du cadrage, distinctes des décisions ci-dessus. Applique-les comme valeurs par défaut, en les documentant :

- Date sans heure : fin de journée à Abidjan, heure et fuseau affichés sans ambiguïté.
- Après échéance : cours et entraînement toujours accessibles ; réponses conservées ; remise du travail fermée jusqu’à une prolongation ou une décision autorisée du plein. Aucun zéro automatique.
- Vue immersive proposée dans le parcours, avec une vue simple équivalente et une préférence mémorisée. La préférence de réduction des mouvements reste indépendante du choix de vue.
- Rappels discrets et dédupliqués via le système existant, arrêtés après remise ou annulation.
- Première livraison centrée sur l’attribution **d’une leçon à un routier**, et sur la révision d’une leçon ou d’un module. Ne pas étendre spontanément le périmètre à un générateur de cursus, à des affectations de masse ou à une nouvelle messagerie.

## 2. Repartir de l’état réel du dépôt

L’audit a porté sur `main`, commit **`44cbad42ba371d46a31740b5c724096b7e9f5a58`**, resté identique entre les vérifications des 9 et 11 décembre. Vérifie le HEAD et les modifications locales avant d’éditer ; cette référence peut avoir évolué depuis.

Lis `AGENTS.md`, `CLAUDE.md`, `docs/IMPLEMENTATION_STATUS.md`, les décisions pertinentes et les règles des répertoires concernés. Réactualise les constats utiles sur le code courant. Présente une courte matrice des permissions, états et contrats communs, puis réalise le développement. Un nouvel audit général interminable ne remplace pas l’implémentation.

Le projet est un monorepo **npm workspaces**, avec Next.js/React côté web, NestJS côté API, Prisma/PostgreSQL et des contrats Zod dans `packages/shared`. Réutilise l’architecture et les versions installées. Ne migre pas le gestionnaire de paquets ou la stack pour cette fonctionnalité.

Si un autre travail est en cours, utilise une branche ou un worktree isolé et coordonne les fichiers communs. Préserve les changements existants. Aucun commit, push, merge ou déploiement sans demande explicite. Le développement et les tests doivent fonctionner sur des données fictives ; aucun accès à la base de production n’est nécessaire.

Les anciennes notes « seul le titulaire lit sa fiche médicale » décrivent la règle précédente. La demande utilisateur ci-dessus autorise l’accès de consultation du plein et remplace cette restriction précise. Mets la documentation à jour, tout en conservant les autres limites de rôle et de confidentialité.

### Fondations à conserver

- Une application unique dont la navigation dépend des permissions, centralisée dans `apps/web/src/lib/navigation.ts`.
- `ScoutProfile` indépendant de `User` : un routier peut exister sans compte ; le rattachement futur réutilise son profil.
- Étape Route calculée selon les règles d’âge ; acquis et décisions officielles validés par les personnes habilitées.
- Lecture libre des cours publiés, même quand une évaluation ou une déclaration officielle est bloquée par le parcours Route.
- Entraînement, lecture, carnet privé, copie d’évaluation et progression officielle distincts.
- Contrôle d’autorisation côté serveur ; le menu n’est qu’un affichage. Écritures via le client existant avec anti-CSRF.
- Publication et versionnement des contenus, chiffrement médical, stockage hors ligne par compte et idempotence des résultats existants.
- Aucune API d’IA ajoutée au produit ; aucun cours, corrigé, chant ou texte scout inventé pour remplir un parcours.

## 3. Constats concrets à corriger

Le dépôt possède déjà une bibliothèque ordonnée, une carte d’aventure avec vue liste, un lecteur par séquences, une expédition, des exercices, un carnet et des révisions espacées. Consolide ces éléments pour former un parcours continu.

| Constat vérifié | Travail attendu |
| --- | --- |
| Les leçons sont triées par `position` dans le catalogue API. | Réutiliser cet ordre canonique dans toutes les vues. |
| L’expédition enchaîne déjà leçon puis exercices dérivés, mais retrie les exercices quand le journal change tout en gardant un `practiceIndex`. | Figer le plan d’une séance et identifier l’exercice courant par une clé stable. |
| Une réussite peut transformer l’ordre `[A, B]` en `[B, A]` au milieu d’une séance. | Empêcher saut, répétition et changement de contenu sous les réponses en cours. |
| Les étapes utilisent l’UUID physique de la leçon ; une nouvelle version peut faire perdre les étapes terminées. | Exposer et utiliser `lessonKey`, avec la version et l’empreinte appropriées. |
| Le lecteur reprend une section par leçon dans un `localStorage` global ; l’accueil reprend la dernière lecture ouverte. | Isoler par compte et reprendre la prochaine action inachevée, avec synchronisation du point de reprise. |
| « Passer » une étape et la terminer utilisent le même marqueur. | Distinguer réalisé, parcouru et passé dans l’état et le bilan. |
| Le lecteur absorbe toutes les erreurs d’enregistrement de lecture. | Afficher et récupérer les erreurs ; distinguer sauvegarde locale et confirmation serveur. |
| Les défis libres mélangent les notions ; les révisions du jour ne sélectionnent que quelques activités échues. | Garder ces usages et ajouter un contexte de révision ciblé par leçon, ordonné. |
| Certains liens de retour, la connexion et la préparation d’appareil perdent le contexte demandé. | Transporter et valider le contexte jusqu’au retour à la tâche interrompue. |
| Les grands modes cérémonie/chant utilisent des portails sans gestion complète du focus. | Réutiliser les dialogues accessibles existants en plein écran. |
| Les flashcards ont un nom accessible générique ; Espace est capturé globalement en cérémonie. | Rendre le contenu pédagogique et les contrôles utilisables au clavier et au lecteur d’écran. |
| Les tests axe existent mais ne sont pas lancés par la CI actuelle. | Les intégrer explicitement aux parcours livrés avec les nouvelles recettes utiles. |

Les deux défauts de logique de l’expédition ont été reproduits avec les fonctions existantes et des données fictives. **87 tests ciblés existants passent dans 7 fichiers**, ce qui ne couvre pas ces scénarios complets. Aucun scan axe, contrôle visuel ni essai lecteur d’écran n’a pu être exécuté pendant cet audit : le navigateur local était incomplet et son téléchargement a échoué. Ne présente pas ces contrôles comme déjà validés.

Sources de départ : [catalogue](https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/pedagogy/module-catalog.service.ts), [expédition](https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/expedition.ts), [lecteur](https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/%28espaces%29/modules/%5Bslug%5D/lecons/%5Bid%5D/lesson-reader.tsx), [CI](https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/.github/workflows/ci.yml).

## 4. Parcours utilisateurs attendus

### 4.1 Accueil du routier : une prochaine action compréhensible

L’accueil propose une seule carte principale et un appel principal, par exemple :

> **Continuer ma révision**
> Histoire du scoutisme · Leçon 2 sur 5
> Reprise : exercice de mémorisation
> Évaluation à remettre le 20 décembre 2026 au plus tard, en fin de journée à Abidjan
> **Continuer**

Cet exemple est fictif. Les titres, le compte des leçons, l’activité et la date sont issus des données réelles. N’affiche pas de durée estimée ou de progression inventée.

La sélection de la carte s’appuie sur les travaux attribués, les échéances, les rattrapages officiels et les séances réellement inachevées. Définis une règle de priorité déterministe et testée, avec une explication courte lorsqu’une urgence prend la priorité. Une date de consultation seule ne suffit pas à décider la prochaine action.

Les autres travaux apparaissent dans une liste compacte, triée par échéance, avec accès à tous les travaux. La bibliothèque et les défis libres restent accessibles. N’ajoute pas plusieurs grandes cartes concurrentes pour expédition, leçon, révision, mission et évaluation.

Depuis le détail d’un travail, l’action **« Passer l’évaluation maintenant »** ou **« Reprendre ma copie »** reste identifiable dès l’attribution. L’immersion ne doit pas la cacher jusqu’à la fin du parcours.

### 4.2 Révision d’un module dans l’ordre

Parcours attendu pour un module de trois leçons :

1. Leçon 1 : lire ou relire, pratiquer ses activités, voir son bilan.
2. Leçon 2 : lire ou relire, pratiquer ses activités, voir son bilan.
3. Leçon 3 : lire ou relire, pratiquer ses activités, voir son bilan.
4. Voir le bilan du module et les notions qui restent à revoir.

Chaque écran affiche le titre réel et la position, par exemple « Leçon 2 sur 3 » et « Exercice 1 sur 2 ». Une action principale fait progresser. « Précédent », « Revoir la leçon », « Quitter » et la liste du parcours restent disponibles selon le contexte.

Le routier peut ouvrir librement une autre leçon depuis la carte ou la liste. Cette exploration ne clôt pas silencieusement sa séance guidée et ne déplace pas son point de reprise sans action explicite. Proposer « Reprendre mon parcours » lorsqu’il revient.

Les activités rédigées déjà intégrées au lecteur comptent dans cette séance ; ne les exécute pas une deuxième fois automatiquement. Les exercices dérivés complètent la leçon concernée. Une leçon sans activité présente un état normal et permet de continuer ; aucun écran de jeu vide et aucune fausse réussite.

### 4.3 Révision d’une leçon attribuée

Depuis une notification, l’accueil ou la fiche du travail :

1. Afficher le module, la leçon ciblée, la consigne, le plein auteur et l’échéance.
2. Ouvrir la bonne version de la leçon dans le contexte du travail.
3. Proposer les activités de **cette leçon**, sans injecter des exercices d’autres leçons.
4. Afficher ce qui a été parcouru, réalisé et laissé à revoir.
5. Proposer l’évaluation liée, accessible aussi directement dès l’étape 1.

L’évaluation est actuellement liée éventuellement à un module, pas à une leçon précise. Affiche sa portée : « Questionnaire du module, pouvant couvrir plusieurs leçons » lorsqu’approprié. N’affirme pas qu’elle vérifie exclusivement la leçon ciblée si le modèle ne le démontre pas.

Un questionnaire adapté doit être choisi parmi les versions publiées. Si aucun n’existe, orienter le plein vers le circuit de rédaction/publication existant. Ne pas générer automatiquement un examen à partir du cours.

### 4.4 Vue immersive et vue simple

Ce sont deux présentations du **même parcours**, avec le même contenu, ordre, contexte, enregistrement et point de reprise.

- **Immersive :** carte d’aventure, repères visuels de progression, transitions discrètes, une séquence à la fois, retours textuels accompagnés éventuellement d’effets.
- **Simple :** liste ordonnée, présentation sobre, lecture directe, commandes explicites et bilan identique.

Changer de vue pendant une lecture ou une activité conserve la position et les réponses. Ne crée pas deux moteurs ni deux états de progression. Réutilise le choix Découverte/Lecture intégrale existant lorsque cela correspond au besoin, sans multiplier les réglages.

Les deux vues doivent être accessibles. Le mode simple ne sert pas à excuser un blocage dans le mode immersif. Les préférences système et applicatives de mouvement sont respectées dans les deux vues ; les sons restent facultatifs, sans information transmise seulement par le son.

### 4.5 Plein : attribuer et suivre

Entrée principale : **Routiers → fiche du routier → Attribuer une leçon**. Une entrée depuis une leçon peut la présélectionner, en réutilisant le même formulaire.

Formulaire compact : module publié, leçon, questionnaire publié compatible, date limite et heure explicite, consigne facultative. Avant validation, afficher la portée du questionnaire et toute cause d’inéligibilité. Réutiliser une dérogation existante uniquement par action explicite habilitée.

Après validation, afficher le travail créé, son destinataire, son échéance et son état ; l’utilisateur doit pouvoir vérifier le résultat immédiatement. Prévenir les doublons de double clic.

Le suivi distingue : à commencer, en cours, remis, correction en attente, résultat publié, échéance dépassée, annulé. Montrer séparément les éléments de révision utiles sans transformer « page ouverte » en « cours maîtrisé ».

### 4.6 Plein : consulter le médical

Entrée **Fiches médicales** visible uniquement au plein habilité, avec recherche par nom/matricule et filtres routiers/chefs. La présentation propose le titulaire et l’état du dossier ; elle ne révèle aucun détail de santé dans la liste.

Ouvrir la fiche complète en lecture seule, réutiliser ses sections existantes et fournir un retour qui conserve recherche, filtre et position de liste. Présentation calme, lisible, sans animation de jeu.

États distincts : fiche renseignée, fiche non renseignée, personne sans compte, chargement, erreur, accès retiré. « Sans compte » ne signifie pas « en bonne santé » et ne doit pas ressembler à un dossier vide déjà enregistré.

## 5. Un seul moteur de parcours et de reprise

Étends le mécanisme d’expédition existant. Un refactoring ciblé est utile pour partager sélection, plan, reprise et navigation ; une réécriture générale n’est pas nécessaire.

### 5.1 Identités et versions

- Ordre canonique : `position` des leçons dans la version du module concernée.
- Identité pédagogique : `lessonKey`, conservée à travers renommages et republications.
- Référence de contenu : ID physique de version, numéro de version et empreinte des activités.
- Exposer les identités nécessaires dans les contrats publics et hors ligne ; maintenir une résolution des liens anciens.
- Renommer une leçon ne remet pas sa progression à zéro. Modifier réellement le contenu ne donne pas automatiquement la maîtrise des nouveaux exercices.
- Une attribution conserve sa version autorisée. Le parcours libre peut suivre la version courante, mais un travail ne bascule pas silencieusement vers celle-ci.
- Contenu retiré ou version devenue indisponible : état explicite et action de réattribution/résolution pour le plein ; ne pas ressusciter un contenu retiré par défaut.

Pour un travail conservant une version autorisée, la récupération du cours et des activités, l’enregistrement de lecture et la correction des exercices résolvent **cette même version côté serveur** à partir du contexte d’attribution validé. Adapter les services actuels, qui se fondent sur la version publiée courante : une republication ne doit ni substituer le contenu du travail ni rendre ses réponses périmées par une simple comparaison avec cette version courante. Le parcours libre conserve son fonctionnement sur la version courante. Une clé de leçon ou un numéro de version envoyé par le client ne constitue pas à lui seul une autorisation d’accès aux archives.

### 5.2 Plan de séance figé

Au début d’une séance, résoudre le périmètre, l’ordre des leçons et les activités. Conserver les identifiants ordonnés et les empreintes, puis déplacer un curseur par identité d’étape/activité.

Une réussite, une invalidation TanStack Query, un changement du journal ou une synchronisation ne retrie jamais la séance active. Les priorités des révisions espacées s’appliquent à une prochaine séance. Si le contenu est retiré ou invalidé, signaler ce changement et proposer une reprise contrôlée.

Le périmètre doit distinguer au minimum une leçon et un module. Ne change pas le mélange volontaire des défis libres. Les révisions espacées gardent leur intention et leur échéancier ; elles ne deviennent pas artificiellement une révision complète du cours.

### 5.3 États honnêtes et source commune

Sépare explicitement :

| Dimension | Exemples d’états | Sens |
| --- | --- | --- |
| Lecture | non ouverte, en cours, fin atteinte | Trace de consultation, pas preuve de compréhension. |
| Activité | à faire, en cours, réalisée, passée, à revoir | Entraînement ; une activité passée n’est pas réussie. |
| Sauvegarde | locale, en attente d’envoi, synchronisée, erreur | Fiabilité de l’enregistrement. |
| Travail attribué | actif, remis, annulé | État métier du travail. |
| Délai | non échu, remis à temps, dépassé | Indépendant de la correction. |
| Correction | en attente, corrigée, publiée | Circuit officiel existant. |

Ces dimensions peuvent être stockées ou dérivées selon l’architecture, sans empiler des statuts contradictoires. L’interface présente seulement les informations utiles. « Expédition terminée » ne doit pas prétendre que tout est maîtrisé si des étapes ont été passées.

Les notes privées, favoris et brouillons du carnet restent personnels. Le nouveau suivi du plein renvoie uniquement les informations nécessaires sur les travaux assignés et les résultats qu’il est déjà autorisé à consulter. Une permission de statistiques n’ouvre pas le carnet privé.

### 5.4 Reprise et navigation

Conserver un contexte de parcours validé : type de parcours, séance, version, leçon/activité, attribution éventuelle et destination de retour interne. Les noms techniques exacts restent libres.

Ce contexte accompagne : suivant/précédent, relecture depuis un exercice, sortie, reprise, carte/liste, notification, connexion, activation et préparation de l’appareil. Valider les destinations avec le mécanisme existant ; aucun retour vers une URL externe arbitraire.

Isoler l’état local par utilisateur et par séance, avec sauvegarde rapide et synchronisation idempotente. Ajouter un point de reprise serveur adapté au parcours pour retrouver la position depuis un autre appareil. Ne pas présenter le `localStorage` seul comme une synchronisation multiappareil.

Définir la résolution de conflits : version/révision optimiste, événements identifiés, conservation des réponses, indication d’une modification plus récente. Le simple écrasement par le dernier appareil arrivé n’est pas une règle suffisante pour une copie ou une attribution. En changeant de compte, aucune reprise ni réponse du compte précédent ne doit apparaître.

Réparer `useLessonCompletion` : ne pas marquer définitivement l’envoi comme effectué avant sa confirmation ou sa mise en file attestée ; distinguer mise en attente hors ligne, refus, erreur temporaire et succès. Permettre une reprise sans double récompense. Réutiliser l’idempotence déjà présente dans `practice.service.ts` et la fiabilité de la file des résultats d’entraînement.

## 6. Accès médical du plein

### Permissions et périmètre

Ajouter une permission dédiée, par exemple `medicalRecord.readAny`, accordée à l’autorité **OFFICIEL**. Dans ce dépôt, cela signifie `ENCADREMENT` avec fonction actuelle `PLEIN`, pas n’importe quel chef ni administrateur.

| Acteur | Fiche personnelle | Fiches des routiers et chefs |
| --- | --- | --- |
| Plein actuel | Droits personnels existants | Consultation autorisée dans le périmètre prévu. |
| Adjoint/assistant/encadrement | Droits personnels existants | Pas d’accès collectif ajouté. |
| Routier/adulte | Droits personnels existants | Pas d’accès à autrui. |
| Administrateur technique | Sa fiche, conformément à D191 | Pas d’accès collectif par héritage administratif. |
| Ancien plein | Ses droits personnels actuels | Ancien droit collectif retiré, y compris avec une session déjà ouverte. |

La demande autorise la **consultation**, pas automatiquement l’édition, la suppression ou l’export des fiches tierces. Conserver les opérations personnelles. Ne pas ouvrir les dossiers de tous les autres comptes adultes ou techniques par simple interprétation du nom `readAny`.

### API et chiffrement

Conserver `/me/medical-record`. Créer un annuaire médical dédié et une lecture d’un titulaire ciblé, par exemple `/medical-records/holders` et `/medical-records/holders/:userId`. Les noms sont indicatifs ; respecte les conventions existantes.

L’annuaire ne doit pas réutiliser aveuglément `AccountsService` : la liste de comptes administrables par le plein exclut actuellement les chefs. Ne pas élargir `account.manage` pour résoudre ce problème.

Contrôler rôle, fonction actuelle, cible et périmètre dans le service. Séparer **acteur qui lit** et **titulaire de la fiche**. Le déchiffrement utilise l’identité du titulaire associée aux données chiffrées, pas l’ID du lecteur.

Journaliser les consultations tierces avec acteur, titulaire, date et révision pertinente, sans contenu médical. Les erreurs ne révèlent pas de détail de santé ni l’existence d’une fiche hors du périmètre autorisé.

### Confidentialité du nouveau parcours

- Modifier l’information « Visible par vous seul » pour expliquer simplement l’accès du plein en fonction.
- Exclure explicitement les nouvelles URL médicales et leur annuaire des caches applicatifs/offline, de la préparation d’appareil et des préchargements.
- Conserver `Cache-Control: no-store`, la lecture sans cache et `gcTime: 0` lorsque pertinent. Les en-têtes seuls ne suffisent pas : `offline/repository.ts` stocke les GET selon sa propre liste d’exclusion.
- À la sortie de la fiche, nettoyer ses données en mémoire. Dès qu’un contrôle serveur ou une actualisation de session révèle la perte d’autorisation, retirer le contenu affiché et purger les données médicales. Le serveur refuse toute nouvelle lecture non autorisée ; ne pas promettre un effacement instantané d’un écran avant que le client apprenne la révocation.
- Aucun contenu médical dans notifications, télémétrie, journaux, noms de fichiers temporaires ou réponses de suivi pédagogique.
- Tester l’accès direct à l’API et le retrait de fonction avec la même session ; ne pas se contenter de masquer le menu.

### Personnes sans compte

`MedicalRecord` est actuellement attaché à **User**. La consultation des fiches existantes doit couvrir routiers et chefs, mais une personne sans compte n’a pas de fiche médicale dans ce modèle.

L’annuaire peut identifier son `ScoutProfile` et afficher « Sans compte — aucune fiche médicale enregistrée ». Ne crée pas de compte artificiel, ne duplique pas le profil et ne prétends pas que la saisie médicale avant compte est livrée. Si cette saisie devient une demande explicite, elle nécessitera une évolution séparée du rattachement et du parcours de renseignement. Documenter cette limite dans le bilan.

## 7. Attribution d’une leçon avec date limite

### 7.1 Modèle et droits

Ajouter une entité métier, par exemple `LearningAssignment`, via une migration additive. Adapter les noms aux conventions du projet. Prévoir au minimum :

- ID de l’attribution ; `ScoutProfile` destinataire.
- Module, `lessonKey`, leçon/version précise autorisée et titre de référence utile à l’historique.
- Questionnaire et version publiés retenus, avec leur portée.
- Auteur, date d’attribution, `dueAt`, consigne facultative.
- Révision pour les modifications concurrentes ; annulation et historique des changements.
- Liens explicites vers les tentatives liées au travail et vers le suivi de parcours nécessaire.

Ne crée pas une nouvelle copie de toute la progression officielle. Les progrès personnels d’entraînement restent rattachés à leur utilisateur ; l’attribution et les résultats métier appartiennent au profil routier. Un rattachement de compte ultérieur retrouve le même dossier.

Opérations : créer, lister, lire, prolonger et annuler. Gestion par le plein actuel ; lecture personnelle par le destinataire. Les autres rôles conservent leurs droits existants, sans accès supplémentaire implicite à ces attributions. Utiliser le contrôle d’autorité au moment de l’écriture, notamment `assertCanAtWrite` ou son équivalent existant.

Vérifier l’éligibilité, la disponibilité des versions, les règles de rattrapage et la limite de tentatives. Une attribution n’est pas une dérogation. Exposer une cause utile au plein et au routier, sans message d’interdiction générique quand une action de résolution existe.

### 7.2 Raccordement aux tentatives

Créer la tentative au **démarrage réel**, jamais lors de l’attribution. Une attribution ne consomme aucun essai. Le démarrage et la reprise sont idempotents.

Respecter la contrainte existante d’une tentative ouverte par routier et évaluation, tous modes concernés. Définir le conflit avec une tentative libre ou papier déjà ouverte ; ne pas l’adopter silencieusement comme copie du travail.

Pour une première version, empêcher deux attributions simultanées incompatibles du même questionnaire pour le même routier, avec explication. Ne pas supprimer l’unicité actuelle pour contourner le problème.

Une ancienne réussite, une tentative libre ou une copie d’un autre travail ne clôt pas rétroactivement l’attribution par simple correspondance de questionnaire. Les liens généraux vers l’évaluation, le mode jeu et les endpoints directs appliquent la même règle de rattachement.

### 7.3 Date, remise et correction

La date choisie est une **date limite de remise**, pas une date d’ouverture. Afficher l’échéance dans `Africa/Abidjan` et stocker un instant UTC.

Convention recommandée pour une date inclusive : une remise demandée le 20 décembre en fin de journée correspond à une borne exclusive au 21 décembre à 00:00 à Abidjan. Affichage : « À remettre le 20 décembre au plus tard, heure d’Abidjan. Fermeture le 21 décembre à 00:00. » La réception doit être strictement antérieure à cette borne exclusive. Tester la dernière seconde admise et l’instant exact de fermeture sans mélanger bornes inclusives et exclusives.

L’API fait foi. Revalider le délai au démarrage, à la remise et à la synchronisation avec une règle commune. La réception finale côté serveur doit être enregistrée de façon cohérente dans la transaction ; le contrôle ne dépend pas du navigateur ou du passage d’un job quotidien.

Une copie remise dans les délais et corrigée ensuite reste **remise à temps**. Le routier ne dépend pas de la disponibilité du correcteur pour respecter son échéance.

Après échéance, conserver les réponses et permettre la lecture. La fermeture de remise concerne le travail expiré ; une activité libre reste régie par ses règles propres et ne peut solder ce travail par contournement. Aucune sanction automatique sur note, acquis ou étape.

Le plein peut prolonger. Conserver auteur, ancienne date, nouvelle date, instant et raison lorsque le circuit le prévoit. Contrôler les modifications concurrentes. Une annulation/prolongation ne doit pas effacer la chronologie d’une première tentative.

### 7.4 Profil sans compte et circuit papier

L’attribution reste attachée à `ScoutProfile`. Le plein voit que la notification numérique et la passation connectée ne sont pas disponibles tant que le compte n’est pas rattaché.

Réutiliser les cours et copies papier existants lorsque pertinent. Une remise papier et sa transcription ultérieure doivent être distinguées : si une date réelle de remise papier est saisie par une personne habilitée, elle est explicite et journalisée selon les règles du circuit, jamais déduite de l’horloge d’un appareil. Décrire et tester cette règle avant de présenter le papier comme équivalent au parcours connecté.

Le rattachement ultérieur ne crée ni nouveau routier, ni double attribution, ni nouvelle tentative artificielle. Les accès et notifications s’appliquent au bon compte.

## 8. Hors ligne, notifications et situations dégradées

### Hors ligne pédagogique

Réutiliser le coffre, les opérations et les résultats existants. Distinguer clairement : cours disponible hors ligne, contenu non téléchargé, progression locale, copie en attente d’envoi, remise acceptée et refus serveur.

Pour une passation attribuée réservée hors ligne, borner l’autorisation à la plus proche de son expiration habituelle et de l’échéance du travail. L’autorisation existante peut expirer avant le travail ; l’interface affiche la borne réellement applicable.

Message explicite : **« Reconnecte-toi et envoie ta copie avant le … »**. Une copie enregistrée localement n’est pas encore remise. L’instant déclaré par l’appareil reste une métadonnée ; l’heure serveur de réception détermine l’acceptation automatique.

Une copie reçue tardivement doit rester récupérable. Montrer les réponses préservées et la possibilité de demander une prolongation au plein. Prévoir une récupération fonctionnelle après décision : le moteur actuel peut annuler une tentative ou rejeter définitivement une synchronisation ; changer seulement `dueAt` ne suffit pas à les rouvrir.

Réutiliser ou étendre le circuit autorisé de reprise avec historique. Ne pas rejouer aveuglément une opération déjà rejetée ni falsifier sa date initiale. Les clés locales de copie incluent le contexte nécessaire ; le seul `evaluationId` ne doit pas faire reprendre la copie d’un autre travail.

### Notifications

Réutiliser `NotificationsService` : attribution, modification d’échéance, annulation si pertinente, et rappels raisonnables. Dédupliquer, cesser les rappels après remise/annulation et lier chaque notification à la bonne destination.

Vérifier `CatchUpReminderKind`, actuellement basé sur `Exclude<NotificationKind, 'ETAPE_NOUVELLE'>` : l’ajout de nouveaux types doit le limiter explicitement aux types de rattrapage. Ne pas casser les rappels existants.

Aucun message réel pendant les tests. Les transports de test suffisent ; l’email reste facultatif selon la configuration. Les notifications médicales éventuelles ne contiennent aucune donnée de santé.

### Erreurs et états particuliers

Ne pas traduire un échec de chargement par « Aucun travail » ou « 0 % ». L’accueil doit différencier données vides, inconnues, non téléchargées, erreur serveur, accès retiré et compte non rattaché.

Garder les sections chargées lorsque seule une requête échoue. Réutiliser `QueryError`, `EmptyState` et les squelettes. Prévoir « Réessayer » et un retour utile sans perdre les réponses.

Un adulte conserve lecture/révision/résultats sans étape Route artificielle. L’encadrement peut prévisualiser les exercices sans créer un historique d’apprenant. Un changement de plein retire l’accès collectif et les écritures officielles dès le contrôle serveur suivant.

## 9. Accessibilité : critères de livraison

Viser **WCAG 2.2 niveau AA** sur les parcours concernés, avec une recette documentée. Ne pas afficher de pourcentage de conformité ni affirmer une certification sur la seule réussite d’axe. La réduction des mouvements d’interaction est aussi une exigence de confort du projet ; le critère spécifique 2.3.3 est de niveau AAA.

### Navigation, titres et focus

- Parcours complet au clavier, sans piège : connexion, choix du travail, leçon, activité, copie, remise, retour.
- Titres structurés et nom de leçon accessible présent pendant toutes les séquences. Ne plus faire disparaître le seul `h1` après le premier écran du lecteur.
- Après un changement volontaire de séquence/question, placer le focus sur un titre ou repère approprié et annoncer brièvement « Séquence 2 sur 4 ». Conserver un ordre de tabulation logique.
- Aucun déplacement de focus pendant une saisie, un enregistrement en arrière-plan, un rappel ou un rafraîchissement réseau.
- Dialogues : focus initial intérieur, Tab/Shift+Tab contenus, arrière-plan non interactif, fermeture accessible et retour au déclencheur. Réutiliser Radix `Dialog`, y compris en cérémonie et chant collectif.
- Raccourcis : ne jamais détourner Espace/Entrée/flèches des champs, boutons, cases, liens et zones éditables. Limiter les raccourcis au contexte actif.
- Focus visible et non masqué par en-tête fixe, bas de page ou clavier virtuel. Tester les éléments lors de leur focus, pas seulement la page au repos.

### Jeux et lecture audio

- Flashcards : question et réponse exposées comme contenu accessible ; action de retournement clairement nommée ; réponse perceptible avant « Je savais » / « À revoir ». Retirer le déplacement de focus qui saute la réponse.
- Mémoire : les cartes ne se referment pas après un délai fixe de 900 ms imposé. Prévoir une poursuite volontaire ou un réglage sans limite, des noms distincts et une annonce du résultat de la paire.
- Associations/ordre : conserver les commandes alternatives au glisser-déposer et les choix accessibles au toucher simple.
- Audio : identifiants uniques des contrôles (`useId` par instance), commandes nommées, paroles/transcription disponibles selon le contenu, absence d’autoplay imposé.
- Suspendre le défilement des paroles pendant l’exploration clavier comme pendant le toucher ; proposer une reprise volontaire. Le mode intégral reste accessible.
- Respecter la réduction des mouvements dans le JavaScript **et** `scroll-behavior`, pas seulement dans les animations CSS. Aucun contenu indispensable ne dépend d’un flip, d’un déplacement ou d’un effet sonore.

### Formulaires, états et contenus

- Libellés persistants, aides et erreurs associés. Les champs requis exposent `required` ou `aria-required` ; l’astérisque masqué de `FormField` seul ne suffit pas.
- Garder facultatives les informations médicales qui le sont ; ne pas rendre obligatoires toutes les données pour simplifier la validation.
- Corriger les références ARIA sans cible, notamment le `headingId` de la passation classique.
- Dates/heures saisissables au clavier, format et fuseau explicites, erreurs précises et données conservées en cas d’échec.
- Annoncer sauvegarde, erreur, attente de synchronisation et remise confirmée avec des régions d’état adaptées. Ne pas annoncer un compte à rebours chaque seconde ni tout le contenu médical à l’ouverture.
- Ne jamais transmettre réussite, retard, état ou consigne seulement par couleur, position, son ou animation.
- Images informatives : alternative utile vérifiée à la rédaction/publication. Images décoratives : alternative vide explicite. Ne pas inventer de descriptions de contenus non consultés.
- Prières, cérémonies, récits et chants gardent leur traitement sobre et leur texte ; aucun quiz noté ou récompense n’est automatiquement imposé à ces contenus.

### Lisibilité et mobile

- Contraste du texte courant : au moins 4,5:1. Le seuil de 3:1 concerne le grand texte au sens WCAG : au moins 18 pt (24 CSS px), ou 14 pt en gras (environ 18,67 CSS px). Vérifier les états et fonds effectivement utilisés, sans arrondir un ratio inférieur au seuil pour le déclarer conforme.
- Indicateurs non textuels nécessaires à l’identification des contrôles/états : 3:1 avec les couleurs adjacentes selon les exceptions du critère. Ne pas conclure qu’une bordure décorative faible suffit à rendre tous les boutons non conformes.
- Reflow à une largeur effective de 320 CSS px, notamment avec une fenêtre de 1280 CSS px au zoom de 400 %, sans perte de contenu/action ni défilement bidimensionnel pour la lecture ordinaire. Tester séparément les formats mobiles, le texte agrandi et le paysage.
- Minimum AA de cible : 24 × 24 CSS px, avec les exceptions et règles d’espacement applicables. Viser environ 44 × 44 pour le confort tactile ; ne pas présenter 44 comme le minimum AA universel.
- Tester cartes longues, dates longues, tableaux du plein, fiches médicales, barres fixes et clavier mobile. L’agrandissement du texte ne doit pas cacher l’action de remise.

Références officielles : [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [dialogue modal](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [contraste texte](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [contraste non textuel](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [taille des cibles](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [focus non masqué](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html), [messages d’état](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [mouvements d’interaction](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html).

## 10. Fichiers à examiner et modifier de façon ciblée

| Domaine | Points d’entrée |
| --- | --- |
| Données et droits | `apps/api/prisma/schema.prisma`, `packages/shared/src/permissions.ts`, `apps/api/src/modules/auth/write-authority.ts` |
| Catalogue/versionnement | `packages/shared/src/modules.ts`, `apps/api/src/modules/pedagogy/module-catalog.service.ts`, services de publication |
| Ordre/reprise | `apps/web/src/lib/expedition.ts`, `reading-position.ts`, `reader-state.ts`, `game-session.ts`, `home.ts` |
| Parcours web | `components/expeditions/expedition.tsx`, `components/home/learner-home.tsx`, `components/modules/adventure-trail.tsx`, `app/(espaces)/modules/[slug]/lecons/[id]/lesson-reader.tsx` |
| Activités | `lib/games.ts`, `components/games/game-play.tsx`, `sequence-game.tsx`, `memory-game.tsx`, `components/practice/activity-runner.tsx`, `flashcards-player.tsx` |
| Journal et fiabilité | `apps/api/src/modules/pedagogy/practice.service.ts`, `apps/web/src/lib/practice-results.ts`, `packages/shared/src/learning.ts` |
| Médical | `apps/api/src/modules/medical/`, `packages/shared/src/medical.ts`, `components/accounts/medical-record-card.tsx`, `lib/api/medical.ts` |
| Annuaire et rattachement | `apps/api/src/modules/users/accounts.service.ts`, modules `scouts` et `leadership` |
| Évaluations | `evaluation-sessions.service.ts`, `evaluation-attempts.service.ts`, `eligibility.ts`, `offline.service.ts` sous `apps/api/src/modules/evaluations/` |
| Passation web | Introduction/passation d’évaluation, mode jeu, composants de réponses, `pedagogical-file.tsx` et fiche routier |
| Audio/cérémonies | `components/reference/audio-player.tsx`, `ceremony-stage.tsx`, lecteur du référentiel |
| Accessibilité commune | `components/form-field.tsx`, `components/ui/dialog.tsx`, `components/query-state.tsx`, `app/globals.css`, préférences et défilement |
| Cache et synchronisation | `apps/web/src/lib/offline/repository.ts`, `attempts.ts`, `operations.ts`, coffre et préparation d’appareil |
| Retour après connexion | `components/auth/session-gate.tsx`, `app/connexion/login-form.tsx`, panneau de préparation d’appareil, `lib/navigation.ts` |
| Notifications/CI | Modules de notifications, `packages/shared/src/notifications.ts`, `.github/workflows/ci.yml`, recettes `apps/web/test/` |

## 11. Ordre de réalisation et coordination

1. **Cadrage ciblé :** vérifier le HEAD, les règles et changements en cours ; figer contrats communs, matrice de droits et états.
2. **Parcours fiable :** identités stables, plan de séance figé, états réalisés/passés, sauvegarde et reprise communes ; corriger les primitives d’accessibilité nécessaires.
3. **Attributions :** modèle, API, échéance, versions, tentatives, interfaces plein/routier et liens vers le parcours partagé.
4. **Médical :** permission dédiée, annuaire et lecture seule, chiffrement et exclusions de cache ; ce lot peut avancer en parallèle après coordination des contrats/permissions.
5. **Continuité :** notifications, connexion/retours, hors ligne, prolongations et récupération des copies.
6. **Recette intégrée :** parcours clavier, lecteur d’écran, mobile, tests métier pertinents, CI et documentation.

L’accessibilité s’applique à chaque lot, elle n’est pas un habillage final. Éviter plusieurs branches modifiant sans coordination le même schéma Prisma, les mêmes permissions ou contrats. Ne créer aucune migration destructive pour faciliter l’intégration.

## 12. Validation attendue

Écrire des tests utiles sur les comportements nouveaux et les défauts reproduits. Réutiliser les suites existantes ; ne pas remplacer la vérification d’un parcours par une collection de snapshots de composants. Bases d’intégration exclusivement dédiées et suffixées `_test`.

### Parcours et apprentissage

1. Trois leçons sont proposées dans leur ordre canonique, avec leurs activités respectives.
2. La réussite de A ne réordonne pas la séance `[A, B]` et ne fait ni sauter ni répéter B.
3. Attribution d’une leçon : aucun exercice d’une autre leçon n’est injecté.
4. Une leçon sans exercice permet de poursuivre ; un échec réseau ne devient pas « aucun exercice ».
5. Relecture depuis un exercice, précédent/suivant, sortie et reprise gardent le contexte.
6. Basculer simple/immersif conserve position et réponses ; ouvrir une autre leçon reste possible sans clôturer la séance guidée.
7. Renommage, déplacement et republication : rapprochement par clé stable, conservation utile de l’historique, aucune maîtrise inventée d’un nouveau contenu.
8. Une activité passée n’est pas présentée comme réalisée ou réussie.
9. Erreur d’enregistrement de lecture visible, récupérable et sans double récompense.
10. Reprise après fermeture, hors ligne, deuxième appareil et changement de compte ; aucun mélange entre personnes.

### Attributions, délais et tentatives

11 . Plein actuel autorisé ; adjoint, assistant, ancien plein et admin non habilités à créer/prolonger ; destinataire correctement isolé d’un autre routier.
12. Attribution visible dès création, sans tentative consommée ; double clic sans doublon.
13. Évaluation disponible immédiatement, même sans lecture/révision préalable et dans les deux vues.
14. Remise avant, à et après la borne ; passage de l’échéance pendant une copie ; même règle sur lien direct, jeu et synchronisation.
15. Remise à temps et correction après échéance : reste à temps.
16. Prolongation/annulation concurrentes ; tentative déjà ouverte ; attribution incompatible ; aucune réussite libre ou antérieure utilisée implicitement.
17. Version attribuée différente de la version courante : lecture, enregistrement de lecture, activités, correction d’exercice et copie d’évaluation restent cohérents après republication ; contenu retiré traité explicitement ; aucune substitution silencieuse ni accès aux archives par paramètre client non autorisé.
18. Copie hors ligne tardive conservée, refus expliqué et récupération réellement possible après décision autorisée.
19. Routier sans compte, circuit papier, rattachement ultérieur au même profil ; aucune étape ni acquis automatique.

### Médical et confidentialité

20 . Plein lit routier et chef ; titulaire conserve ses opérations personnelles, administrateur compris.
21 . Autres rôles refusés pour autrui ; ancien plein refusé avec sa session existante ; édition/suppression/export tiers non accordés implicitement.
22 . Titulaire utilisé au déchiffrement ; absence de fiche/sans compte correctement présentées ; annuaire couvre les chefs sans élargir la gestion de comptes.
23 . Nouvelle route et annuaire jamais stockés dans IndexedDB/cache/préparation hors ligne ; purge dès la révocation détectée par contrôle serveur ou actualisation de session ; aucun contenu de santé dans les logs/notifications.
24 . Suivi pédagogique ne renvoie ni notes privées, ni favoris, ni médical, ni corrigé non autorisé.

### Accessibilité et expérience

25 . Clavier de bout en bout dans les deux vues et pour le plein ; focus visible, transitions cohérentes, aucune commande masquée.
26. Dialogues cérémonie/chant : focus intérieur, confinement, fermeture, restauration ; Espace fonctionne sur les boutons et cases.
27. Flashcards : question et réponse perceptibles ; mémoire sans délai imposé ; alternatives aux gestes fonctionnelles.
28. Dates, erreurs, champs requis, état de sauvegarde et remise annoncés correctement ; aucune référence ARIA invalide ni ID dupliqué.
29. Formats mobiles 320/390 px et bureau 1280 px ; zoom 200/400 % sur une fenêtre adaptée, dont 1280 px à 400 % pour 320 CSS px effectifs ; texte agrandi, paysage, mouvements réduits et clavier mobile.
30. Au moins une recette manuelle documentée avec lecteur d’écran, par exemple VoiceOver/Safari ; ne pas revendiquer une couverture des autres lecteurs sans les avoir testés.

Exécuter les vérifications prescrites par le dépôt : `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, puis les tests d’intégration pertinents sur la base dédiée. Réutiliser les recettes navigateur existantes, notamment `accessibilite.browser.mjs`, `excellence.browser.mjs`, `referentiel.browser.mjs`, `immersive.browser.mjs` et les scénarios offline/papier concernés.

Brancher un scan axe explicite dans la CI pour les principaux parcours modifiés, en assurant la disponibilité de la dépendance. L’absence de `AXE_PATH` ne doit pas donner l’impression qu’un scan a réussi. Traiter les violations pertinentes, y compris celles dont l’impact axe est moins élevé ; la classification axe n’est pas une preuve de conformité WCAG.

Pour tout contrôle bloqué, indiquer l’environnement, la commande, l’échec et ce qui reste à vérifier. Ne jamais annoncer de réussite pour une recette non exécutée.

## 13. Documentation et rapport de développement

Mettre à jour les décisions et documents concernés, `docs/IMPLEMENTATION_STATUS.md`, le changelog, la matrice de permissions, les règles de date/synchronisation et l’information médicale. Corriger les commentaires médicaux anciens sur l’administrateur : D191 lui accorde déjà sa fiche personnelle, sans accès à autrui.

Le rapport final doit expliquer ce qui a été livré, où le plein et le routier trouvent les nouvelles actions, le comportement de la reprise et des échéances, les migrations additives, les validations réellement exécutées et les limites restantes. Joindre des captures avec données fictives si elles facilitent la revue.

Le résultat doit être concret et vérifiable avant une éventuelle demande de publication. Il doit permettre à un routier de savoir immédiatement **quoi travailler, où il en est, comment continuer et quand remettre son évaluation**, tout en conservant la liberté de consulter les autres leçons.
