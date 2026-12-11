# Tesla — audit d’accessibilité et des parcours apprenants

11 décembre 2026 · **Référence :** `main`, commit `44cbad42ba371d46a31740b5c724096b7e9f5a58`

## 1. Conclusion et décisions à préserver

Tesla possède déjà l’ordre des leçons, le lecteur, l’entraînement, les expéditions et les évaluations. La priorité est de fiabiliser leur continuité, de rendre les commandes accessibles et d’intégrer les attributions sans conditionner l’évaluation à l’entraînement.

Trois exigences utilisateur constituent le cadre de la prochaine implémentation :

- **Parcours guidé dans l’ordre, avec accès libre aux autres leçons.** L’ordre guide la prochaine action ; il ne verrouille pas la bibliothèque.
- **Une leçon précise attribuée par le plein à un routier, avec évaluation accessible dès l’attribution et à terminer avant la date limite.** La date n’est pas une date d’ouverture. Lire toutes les sections, faire les exercices ou obtenir des XP ne doit pas devenir un préalable.
- **Consultation par le plein des fiches médicales des routiers et des chefs.** L’extension demandée est une lecture de fiches tierces ; elle ne confère pas un droit général de modification, d’export ou de consultation à tout l’encadrement.

Deux défauts de logique sont reproduits : les exercices d’une expédition peuvent changer de place pendant la partie, et la reprise peut être perdue après publication d’une nouvelle version. Plusieurs obstacles d’accessibilité sont établis dans le code, particulièrement pour les pleins écrans, les raccourcis clavier et les flashcards. Ces constats justifient des corrections ciblées avant d’ajouter de nouveaux parcours.

## 2. Périmètre, preuves et limites

L’audit porte sur ce commit, après lecture des [règles][rules] et de [l’état d’implémentation][status]. Les déploiements historiques documentés ne prouvent pas l’état actuel de production. Aucune donnée médicale réelle ni base de production consultée ; aucun fichier du dépôt, migration ou déploiement modifié.

| Vérification | Résultat et portée |
| --- | --- |
| Lecture du code | Permissions, identité, accueil, navigation, lecteurs, expéditions, entraînement, évaluations, hors ligne et composants d’accessibilité étudiés. |
| Tests unitaires existants | **7 suites, 87 tests réussis**, code de sortie 0 : home, expedition, navigation, lesson-sections, games, game-session et reading-position. |
| Reproductions complémentaires | Deux scénarios exécutés avec les fonctions réelles et des données fictives : réordonnancement A/B et perte de reprise après changement d’ID de leçon. |
| Navigateur, axe, lecteur d’écran | **Non exécutés.** Le fichier /usr/bin/chromium est un lanceur sans binaire utilisable ; le téléchargement de remplacement a été refusé avec une réponse 403. |
| Recette avec API simulée | Préparée mais **non exécutée**. Aucune capture ou observation de rendu ne provient de cette préparation. |
| Intégration API, base, build complet | Non exécutés dans cet audit ciblé. Les suites existantes examinées constituent des points d’appui, pas des résultats supplémentaires annoncés. |

Commande exécutée depuis la racine du dépôt, avec Vitest 5.0.5 et Node 24.24.0 :

```bash
npm run test -w @tesla/web -- src/lib/home.test.ts src/lib/expedition.test.ts src/lib/navigation.test.ts src/components/modules/lesson-sections.test.ts src/lib/games.test.ts src/lib/game-session.test.ts src/lib/reading-position.test.ts
```

Les reproductions importent directement les fonctions réelles de lib/expedition.ts :

| Scénario fictif et fonctions appelées | Sortie constatée |
| --- | --- |
| Une leçon, exercices dérivés A/B ; A est due, aucun exercice maîtrisé. Appeler expeditionSteps, puis rappeler avec A maîtrisée et plus aucune révision due. | Ordre A/B puis B/A. L’index 0 passe de A à B ; l’index suivant revient à A. |
| completeStep(expeditionStart(1), « lesson:physical-lesson-v1 »), puis expeditionSteps avec la même leçon pédagogique portant l’ID physical-lesson-v2. Appeler currentStep et expeditionProgress avec l’ancien état. | Reprise sur « lesson:physical-lesson-v2 » ; zéro étape achevée reconnue. |

Les assertions ont réussi, sans remplacer la logique métier. Les 87 tests existants ne couvrent pas ces transitions. Aucune suite reader-state.test.ts n’existe : reading-position.test.ts ne vérifie pas son stockage des sections. Le dépôt reste propre après exécution.

Dans ce rapport, **P1** désigne un obstacle majeur à la continuité, au clavier ou à l’accès au contenu ; **P2**, une correction nécessaire à la fiabilité ou à la compréhension du parcours. Cette priorisation produit n’est pas un score de conformité WCAG. Les effets visuels, la taille réelle des cibles et le comportement exact des lecteurs d’écran restent à mesurer.

## 3. Bases solides à conserver

L’API fournit déjà les leçons ordonnées et les liens précédent/suivant. Cet ordre doit réunir liste, carte, lecteur et révisions guidées. Les défis libres peuvent conserver leur variété. [Source : catalogue][catalog]

Les permissions distinguent l’apprentissage personnel, la consultation pédagogique, les décisions du plein et l’administration technique. La lecture des modules publiés est libre pour les rôles pédagogiques ; les adultes disposent de leurs cours, entraînements et résultats sans être intégrés artificiellement à la progression Route. La fonction de plein est vérifiée dans l’autorité effective. [Source : permissions][permissions]

L’interface possède déjà langue française, zoom autorisé, lien d’évitement, navigation nommée, page courante exposée, dialogues Radix et formulaires structurés. Les sons sont désactivés par défaut ; réduction des mouvements et alternative en liste à la carte existent. Réutiliser ces composants et vérifier leurs assemblages. [Sources : document][layout], [structure][shell], [navigation][nav], [dialogue][dialog], [formulaires][fields], [questions][answers], [préférences][preferences], [carte][trail]

Lecture et pratique possèdent un journal ; notes et favoris restent personnels. Les statistiques fournissent des agrégats. Le suivi du plein doit exposer les attributions et résultats autorisés en préservant cette frontière. [Sources : journal][practice], [carnet][notebook]

## 4. Matrice des rôles et des parcours

| Situation | Parcours attendu | Cas à couvrir dans l’évolution |
| --- | --- | --- |
| Plein en fonction | Accueil de supervision, fiche pédagogique, attribution d’une leçon, suivi des remises et décisions officielles ; nouvelle lecture médicale autorisée. | Retrait de fonction pendant une session ; accès direct à une URL ; nouvelle permission médicale distincte du suivi pédagogique. |
| Adjoint ou assistant | Fonctions d’encadrement existantes, préparation et aperçu des activités ; fiche médicale personnelle. | Ne pas hériter automatiquement de la lecture médicale tierce ou des nouvelles décisions réservées au plein. |
| Routier avec compte rattaché | Accueil, cours guidés ou libres, pratique, attributions, évaluation, résultats et progression Route personnelle. | Passage simple/immersif, interruption, échéance, version republiée, synchronisation tardive. |
| Compte routier non rattaché | Accès aux contenus permis par son rôle, puis explication claire du rattachement nécessaire pour les opérations liées à sa fiche. | Ne pas afficher « aucune attribution » ou « 0 % » lorsque le profil métier manque. |
| Routier sans compte | Fiche pédagogique et activités papier conservées ; attribution rattachée au profil métier. | Aucun compte ni second profil créé implicitement ; notification numérique indisponible explicitement. |
| Adulte ou routier sorti | Cours, entraînement et résultats propres selon les règles adultes. | Pas d’étape Route ni de rattrapage artificiel ; conservation de l’historique lors du changement de statut. |
| Administrateur technique | Comptes, identités et nominations autorisés ; fiche médicale personnelle. | Son rôle ne suffit pas à lire la santé d’autrui ni à valider des acquis. |

Cette matrice découle des [permissions][permissions], du [rattachement][linking] et de la [gestion des comptes][accounts]. ScoutProfile porte l’histoire pédagogique indépendamment du compte User, qui porte la connexion et des données personnelles. Garder ces deux identités explicites dans les contrats API.

La connexion doit aussi préserver l’intention initiale. Le paramètre de destination peut être remplacé par la préparation de l’appareil après ouverture du coffre ; cet écran ne reprend que l’indication de préparation. Une notification d’attribution ne doit donc pas perdre sa destination après connexion ou première préparation. Conserver une destination interne validée et y revenir ensuite. [Sources : connexion][login], [appareil][device]

## 5. Constats prioritaires de navigation et de révision

### P1 — L’activité courante peut changer après un résultat

L’expédition trie les exercices dérivés selon les notions dues ou maîtrisées. Son composant reconstruit cette liste lorsque le journal change, tandis que la progression garde un index numérique. Dans la reproduction, l’ordre initial A/B devient B/A après la réussite de A : l’index 0 désigne alors B ; « Continuer » conduit ensuite à A. Le défaut concerne les exercices d’une leçon, pas un réordonnancement démontré des leçons elles-mêmes. [Sources : moteur][expedition-core], [composant][expedition-ui]

**Correction :** figer la sélection ordonnée au démarrage d’une séquence et reprendre par identité d’activité. Réconcilier explicitement un contenu devenu indisponible. Les changements de maîtrise peuvent influencer la prochaine séquence, sans remplacer l’exercice affiché pendant la séquence courante.

### P1 — La reprise ne résiste pas aux versions

Les étapes achevées utilisent l’ID physique de la leçon. Lorsque la publication crée de nouveaux IDs, les anciennes étapes ne correspondent plus, même pour la même leçon pédagogique. La reproduction retrouve la première leçon et zéro étape reconnue. Elle ne démontre pas une suppression de données : la correspondance entre l’historique et le nouveau parcours échoue. [Source : identités et calcul de progression][expedition-core]

**Correction :** transmettre la clé sémantique de leçon, conserver la version et identifier les activités durablement. Ne pas reconstituer l’identité par titre. Prévoir le maintien des étapes inchangées, la présentation des contenus modifiés et un état explicite pour les contenus retirés. Une attribution, elle, doit conserver les versions de référence choisies.

### P2 — Les révisions libres ne constituent pas encore un parcours ordonné

Le lecteur conduit vers la leçon suivante, puis les défis du module. Le lanceur de défis filtre au niveau du module ; les parties ordinaires cherchent de la variété entre leçons et ordonnent aussi par difficulté. Le mode Révisions prend les activités dues dans l’ordre de la banque, avec une limite de cinq, sans tri supplémentaire par date d’échéance. Ces choix répondent à un entraînement libre, mais ne fournissent pas une révision guidée de chaque leçon. [Sources : fin du lecteur][reader-end], [lanceur][gameplay], [sélection][selection]

**Correction :** proposer « Réviser cette leçon » puis « Leçon suivante » à partir de l’ordre canonique. Afficher le périmètre de la révision et son état vide. Conserver les défis transversaux comme entrée volontaire. Une notion due peut être prioritaire dans la leçon courante sans modifier l’ordre pédagogique entre leçons.

### P2 — Reprise, lecture terminée et contexte sont confondus

La reprise d’accueil se fonde sur la dernière leçon ouverte, pas sur une leçon nécessairement inachevée ni sur l’état de l’expédition. Les sections du lecteur sont enregistrées dans un stockage global à l’appareil, sans compte ni version. Certains liens précédent/retour perdent le contexte d’expédition. Enfin, l’enregistrement de lecture marque l’envoi avant son succès puis absorbe les erreurs, sans reprise automatique dans ce composant. [Sources : accueil][home], [dernière lecture][last-reading], [état du lecteur][reader-state], [liens et enregistrement][reader-end]

**Correction :** partager un état de reprise par compte, leçon sémantique, version et section. Séparer « ouverte », « lue », « passée volontairement », « exercice terminé » et « acquis validé ». Garder le contexte au retour d’une activité. Un échec de synchronisation doit conserver l’événement en attente et informer sobrement l’utilisateur.

### P2 — Certaines erreurs ressemblent à une absence de travail

L’accueil charge plusieurs sources et utilise des valeurs absentes ou nulles pour construire sa suggestion, sans présentation dédiée de leurs erreurs. Une panne peut donc masquer une reprise ou un rattrapage et laisser place à l’exploration. Ce risque est établi par les branches du code ; son rendu n’a pas été observé en navigateur. [Source : accueil apprenant][learner-home]

Distinguer chargement, absence réelle, erreur avec réessai, copie locale datée, contenu non téléchargé, profil non rattaché et droit retiré. Éviter de présenter une donnée inconnue comme zéro. Les composants communs d’erreur et d’état vide permettent de le faire sans inventer une nouvelle navigation.

## 6. Constats prioritaires d’accessibilité

### P1 — Modalité et clavier des pleins écrans

Les modes cérémonie et chant collectif déclarent un dialogue modal dans un portail. Ils gèrent notamment Escape et le défilement de la page, mais n’implémentent pas le focus initial, son confinement, l’inertie du fond ou le retour au déclencheur. L’attribut aria-modal ne fournit pas ces comportements. Le risque est de laisser le clavier dans le contenu masqué. Réutiliser le dialogue Radix existant, avec une seule modale active. [Sources : cérémonie][ceremony], [chant collectif][audio-full]

Dans la cérémonie, un écouteur global intercepte Espace, PageDown et flèche droite sans filtrer la cible. Espace sur un bouton ou une case peut donc avancer la cérémonie au lieu d’activer la commande. Exclure les contrôles interactifs, contenus éditables et raccourcis modifiés ; prévenir l’action native uniquement lorsqu’un raccourci est effectivement applicable. [Source : gestion du clavier][ceremony]

### P1 — Question et réponse des flashcards mal exposées

Le bouton de carte reçoit un nom accessible générique « Retourner la carte » ou « Revoir la question », qui remplace son texte comme nom. Après retournement, le focus est placé sur « Je savais » sans annonce organisée de la réponse. Séparer contenu et action, ou établir des associations explicites ; rendre le contenu révélé perceptible avant l’autoévaluation. [Source : flashcards][flashcards]

### P2 — Repères de lecture et annonces incomplets

Le changement de section du lecteur déclenche un défilement sans déplacement de focus, et le titre principal disparaît après la première section. Plusieurs joueurs et l’évaluation remplacent la question sans cible de focus déterminée. L’évaluation classique utilise aussi un aria-labelledby dont la cible n’est pas affectée au titre. [Sources : lecteur][reader], [évaluation][evaluation-ui]

Conserver un titre accessible stable. Après une navigation volontaire, focaliser le titre de section ou question et annoncer brièvement « 2 sur 6 ». Ne pas déplacer le focus pendant une saisie, une sauvegarde ou une actualisation réseau. Corriger les relations ARIA en réutilisant les groupes de questions natifs.

### P2 — Temps imposé, champs et audio

Le jeu de mémoire retourne les cartes non appariées après 900 ms et nomme toutes les cartes cachées de façon identique. Prévoir une poursuite volontaire ou un délai ajustable, avec option sans limite ; donner un repère de position et garder un retour de résultat lisible. La longueur maximale des textes rend nécessaire un contrôle à petite largeur, sans pouvoir affirmer une troncature avant rendu. [Source : mémoire][memory]

Le composant de champ signale l’obligation par un astérisque masqué aux technologies d’assistance ; plusieurs contacts médicaux ne transmettent pas required ou aria-required aux champs. Ajouter cette sémantique sans rendre obligatoires des informations de santé facultatives. [Sources : champs][fields], [contacts médicaux][medical-form]

Les contrôles audio réutilisent un ID constant pour la vitesse ; plusieurs instances rendent l’association label/contrôle ambiguë. Le suivi des paroles se suspend à la molette ou au toucher, puis reprend après huit secondes, sans équivalent complet pour l’exploration clavier. Employer des IDs uniques et une commande persistante de suivi avec reprise volontaire. [Source : contrôles audio][audio-controls]

### P2 — Mouvement et risques visuels à mesurer

La carte impose un défilement fluide et certaines zones audio conservent une classe de défilement fluide malgré la préférence de réduction. Les règles globales réduisent animations et transitions, mais pas ce comportement. Centraliser le défilement et respecter les préférences système et application. [Sources : carte][trail], [audio][audio-controls], [styles][styles]

Les couleurs source donnent de bons ratios pour le texte secondaire sur fond clair, environ 6,53:1, et le bordeaux sur blanc, environ 14,83:1. L’or sur blanc est à 2,23:1 ; certaines bordures et certains anneaux semi-transparents méritent une vérification dans leurs états réels. Un ratio de bordure isolé ne suffit pas à conclure pour tout un composant. Tester aussi les descriptions d’images informatives, les transcriptions audio, les commandes de fermeture, le focus sous les barres fixes et le texte agrandi. Aucun défaut visuel mesuré n’est revendiqué ici. [Source : palette][styles]

## 7. Expérience recommandée et intégration des demandes

### Un parcours, deux présentations

La vue simple affiche une liste ordonnée avec « Reprendre », « Lire », « Réviser cette leçon » et la suivante. La vue immersive présente les mêmes étapes sur la carte ou dans l’expédition. Les deux partagent ordre, contenu, disponibilité et état de reprise. Le changement de présentation conserve la leçon et la section, sans recréer une progression parallèle.

L’accès libre reste visible dans les deux vues. Passer une étape n’équivaut ni à l’avoir lue ni à la maîtriser. L’absence d’exercices pour une leçon n’interrompt pas le parcours. Une leçon terminée offre une suite explicite ; la révision globale reste une action distincte. La progression ludique et les acquis officiels gardent des libellés différents.

### Attribuer et suivre une leçon

Depuis la fiche pédagogique, le plein choisit le routier, la leçon publiée, l’évaluation réellement adaptée, la date limite et d’éventuelles consignes. Si un questionnaire couvre tout un module, ce périmètre doit être visible ; l’application ne doit pas le présenter comme spécifique à la leçon par simple association.

L’attribution référence ScoutProfile, la leçon sémantique et ses versions, l’auteur, l’échéance et son historique. Elle reste distincte d’une tentative : une copie est créée lorsque l’apprenant commence. Les vues « À travailler » et la fiche du plein partagent des états compréhensibles : attribuée, en cours, remise, à corriger, résultat disponible, échéance dépassée ou annulée. La lecture et les exercices ne prouvent pas la remise officielle.

Figer le questionnaire ne suffit pas : la banque actuelle utilise la version publiée courante, l’enregistrement des résultats compare son empreinte et la lecture refuse un ID de leçon d’ancienne version. Une attribution autorisant une version antérieure doit fournir un contexte validé côté serveur à la lecture, à la banque et aux enregistrements de lecture/résultat. Préserver cet accès limité sans ouvrir tous les contenus archivés. [Sources : banque et résultats][practice-versions], [lecture][practice]

L’évaluation est accessible immédiatement. Le serveur doit appliquer une même règle à l’introduction, à la passation classique, au mode jeu, à la préparation hors ligne et à la remise. L’attribution ne doit pas contourner silencieusement les conditions existantes d’étape, de rattrapage ou de nombre de tentatives : détecter leur incompatibilité dès la création et traiter explicitement l’autorisation nécessaire. [Source : éligibilité][eligibility]

Documenter fuseau, heure de clôture, comparaison et autorité serveur. Pour une date seule, proposition : « À remettre le 20 décembre au plus tard. Fermeture le 21 à 00:00 », en Africa/Abidjan, avec borne exclusive ; éviter « avant 23:59 ». Correction et publication restent possibles après une remise acceptée dans les temps. Le dépassement ne produit ni zéro ni acquis automatiques et ne supprime pas l’accès au cours.

### Hors ligne, reprise et notifications

Le mécanisme actuel vérifie l’expiration au moment de la réception serveur et conserve séparément la date déclarée par l’appareil. Un rejet peut annuler la tentative et figer les métadonnées de réception. Une simple prolongation de date ne suffit donc pas forcément à rendre une copie rejetée resoumettable. Prévoir un traitement explicite, conserver les réponses et distinguer « terminée sur cet appareil », « en attente d’envoi » et « reçue ». Le comportement d’une copie terminée hors ligne puis reçue après la limite doit être documenté avant livraison. [Source : synchronisation des tentatives][offline-submit]

Les notifications réutilisent le service existant, un lien direct fiable et une clé de déduplication. Elles ne remplacent pas le tableau de travail et ne contiennent aucune information médicale. Lors de l’ajout de catégories, vérifier les types de rappels existants afin qu’une union élargie ne les inclue pas par erreur.

### Fiches médicales : lecture dédiée du plein

Actuellement, MedicalRecord est lié à User et les routes concernent exclusivement le compte connecté : le modèle ne permet pas de dossier médical pour un profil sans compte. Ne pas créer de faux compte pour contourner cette limite. Ajouter une permission tierce ciblée et des routes vérifiant le plein en fonction, avec distinction entre acteur consultant et titulaire. La liste doit inclure les chefs autorisés ; la gestion des comptes du plein, limitée aux routiers et adultes, ne convient pas comme annuaire médical. [Sources : médical actuel][medical-api], [gestion des comptes][accounts]

L’écran expose clairement le titulaire, la date de mise à jour et le caractère consultatif. Distinguer fiche vide, personne sans compte, droit refusé, réseau absent et indisponibilité de la fonction. Mettre à jour le texte de confidentialité qui affirme actuellement une consultation exclusivement personnelle.

Les nouvelles réponses doivent rester hors du cache et du coffre local : l’exclusion actuelle vise le chemin personnel seulement. Ajouter les nouveaux préfixes aux exclusions, maintenir les réponses no-store et purger la mémoire à la fermeture, à la déconnexion ou lorsqu’un refus serveur ou une actualisation détecte la perte de droit. Ne pas promettre l’effacement instantané d’une fiche déjà affichée avant cette détection. Journaliser qui a consulté qui, sans recopier le contenu médical. [Sources : exclusions hors ligne][offline-cache], [contrôleur médical][medical-api]

## 8. Plan priorisé et critères de recette

**Lot 1 — Fiabilité commune.** Corriger les deux reproductions, introduire les identités stables, clarifier les états et conserver le contexte. Ajouter des tests ciblés sur A/B, nouvelle version, contenu retiré, passage volontaire et changement de compte. Vérifier que le parcours libre reste accessible et qu’une nouvelle réussite ne change pas l’activité en cours.

**Lot 2 — Accessibilité des composants.** Corriger modalité, Espace et flashcards, puis focus des séquences, mémoire, champs et audio. Réutiliser les primitives existantes. Chaque correction doit avoir une vérification adaptée à son effet observable, sans multiplier les tests qui ne font que reproduire l’implémentation.

**Lot 3 — Parcours, attributions et médical.** Brancher les deux présentations sur le même état ; ajouter les permissions, contrats et écrans ; traiter échéances, versions et synchronisation. Tester sur base dédiée les autorisations positives et négatives, le retrait du plein, les accès directs, les doublons, la remise exactement à la limite et la récupération d’une copie rejetée. Aucun contenu de santé ne doit apparaître dans les caches ou dans les notifications.

**Lot 4 — Recette réelle et intégration continue.** Exécuter les contrôles suivants lorsque le navigateur et l’environnement sont disponibles :

| Parcours de recette | Résultat attendu |
| --- | --- |
| Connexion → préparation → attribution | Destination conservée, session correcte, absence de boucle de redirection. |
| Simple → immersif → retour → reconnexion | Même leçon et section ; aucun saut ou répétition causé par un rafraîchissement. |
| Guidé et accès libre | Prochaine leçon selon l’ordre auteur ; autres leçons consultables immédiatement. |
| Évaluation attribuée | Démarrage immédiat ; contrôle serveur de la remise ; correction possible après échéance. |
| Réseau coupé, rétabli, quota local, session expirée | Message utile, réponses conservées, état d’envoi véridique, aucune autorisation déduite du seul cache. |
| Plein, adjoint, routier, adulte, administrateur | Menus cohérents et refus API des accès interdits, y compris par URL. |
| Clavier et lecteur d’écran | Titres, noms, groupes et états compréhensibles ; focus visible et restauré ; aucun piège ou raccourci détournant les contrôles. |
| Mobile et agrandissement | Largeur effective de 320 pixels CSS, par exemple 1 280 pixels à 400 % ; contrôles à 200 %, paysage et clavier virtuel sans perte d’action essentielle. |

Un script axe existe déjà pour certaines pages publiques, routier et chef ; seuls les impacts serious/critical y sont bloquants. Un autre script rend axe facultatif lorsque son chemin n’est pas fourni. La CI inspectée exécute notamment les parcours hors ligne, comptes, balayage d’interface et papier, mais pas ces recettes d’accessibilité complètes. Rendre le scan explicite et inclure les nouveaux écrans, tout en conservant une recette clavier et lecteur d’écran : axe ne démontre pas à lui seul l’accessibilité d’un parcours. [Sources : script axe][axe], [axe facultatif][optional-axe], [CI][ci]

## 9. Référentiel de validation

La cible proposée est **WCAG 2.2 niveau AA**, sans déclaration de conformité avant les vérifications effectives. Les critères suivants cadrent la recette :

- **Cibles :** le critère 2.5.8 prévoit 24 × 24 pixels CSS ou des conditions alternatives, avec exceptions. Viser 44 × 44 améliore le confort ; toute cible inférieure à 44 ne constitue pas automatiquement un échec AA. [W3C — taille minimale][w3c-target]
- **Contraste :** 4,5:1 pour le texte courant ; 3:1 pour le grand texte, soit au moins 18 points/24 pixels CSS, ou 14 points gras/environ 18,67 pixels CSS. Appliquer les exceptions du critère et vérifier les états réels. [W3C — contraste][w3c-contrast]
- **Reflow :** largeur effective équivalente à 320 pixels CSS, par exemple une fenêtre de 1 280 pixels à 400 % ; ne pas cumuler arbitrairement viewport de 320 pixels et zoom à 400 %. Le contenu reste exploitable sans défilement bidirectionnel, hors exceptions. [W3C — redistribution][w3c-reflow]
- **Mouvement :** respecter les préférences reste un objectif de qualité ; le critère général de désactivation des animations déclenchées par interaction, 2.3.3, est de niveau AAA. Ne pas transformer toute animation en défaut AA présumé. [W3C — animations][w3c-motion]
- **Dialogues :** le modèle ARIA recommande focus initial adapté, tabulation contenue, fermeture clavier et retour cohérent au déclencheur. Il guide l’implémentation sans constituer une certification. [W3C — dialogue modal][w3c-dialog]

La livraison pourra être considérée prête lorsque les défauts reproduits sont corrigés, les règles métier confirmées sont conservées, les accès négatifs sont testés et les principales tâches sont accomplies dans les deux présentations au clavier et sur petit écran. Le compte rendu devra nommer précisément les vérifications réalisées et celles qui restent ouvertes.

[rules]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/AGENTS.md
[status]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/docs/IMPLEMENTATION_STATUS.md#L1-L62
[catalog]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/pedagogy/module-catalog.service.ts#L135-L214
[layout]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/layout.tsx#L39-L47
[dialog]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/ui/dialog.tsx#L1-L58
[permissions]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/packages/shared/src/permissions.ts#L75-L185
[shell]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/layout/dashboard-shell.tsx#L71-L143
[nav]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/layout/app-nav.tsx#L61-L112
[fields]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/form-field.tsx#L20-L50
[answers]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/evaluations/answer-fields.tsx#L16-L58
[preferences]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/preferences.ts#L1-L50
[trail]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/modules/adventure-trail.tsx#L299-L336
[practice]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/pedagogy/practice.service.ts#L275-L424
[practice-versions]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/pedagogy/practice.service.ts#L69-L160
[notebook]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/pedagogy/notebook.service.ts#L16-L49
[linking]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/scouts/scout-profiles.service.ts#L637-L693
[accounts]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/users/accounts.service.ts#L124-L175
[login]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/connexion/login-form.tsx#L70-L108
[device]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/offline/device-panel.tsx#L66-L85
[expedition-core]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/expedition.ts#L35-L107
[expedition-ui]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/expeditions/expedition.tsx#L55-L166
[reader-end]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/(espaces)/modules/[slug]/lecons/[id]/lesson-reader.tsx#L306-L395
[gameplay]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/games/game-play.tsx#L73-L179
[selection]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/games.ts#L253-L285
[home]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/home.ts#L47-L106
[last-reading]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/offline/use-offline-images.ts#L41-L87
[reader-state]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/reader-state.ts#L1-L47
[learner-home]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/home/learner-home.tsx#L42-L159
[ceremony]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/reference/ceremony-stage.tsx#L87-L246
[audio-full]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/reference/audio-player.tsx#L535-L580
[flashcards]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/practice/flashcards-player.tsx#L35-L70
[reader]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/(espaces)/modules/[slug]/lecons/[id]/lesson-reader.tsx#L125-L207
[evaluation-ui]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/(espaces)/evaluations/[id]/passer/take-evaluation.tsx#L141-L220
[memory]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/games/memory-game.tsx#L117-L188
[medical-form]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/accounts/medical-record-card.tsx#L211-L248
[audio-controls]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/components/reference/audio-player.tsx#L346-L430
[styles]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/app/globals.css#L1-L323
[eligibility]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/evaluations/eligibility.ts#L56-L113
[offline-submit]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/evaluations/offline.service.ts#L145-L220
[medical-api]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/api/src/modules/medical/medical-records.controller.ts#L37-L99
[offline-cache]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/src/lib/offline/repository.ts#L14-L91
[axe]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/test/accessibilite.browser.mjs#L1-L130
[optional-axe]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/apps/web/test/excellence.browser.mjs#L22-L28
[ci]: https://github.com/PaterneSeka1/tesla/blob/44cbad42ba371d46a31740b5c724096b7e9f5a58/.github/workflows/ci.yml#L135-L161
[w3c-target]: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
[w3c-contrast]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
[w3c-reflow]: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
[w3c-motion]: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
[w3c-dialog]: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
