# Changelog

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions selon SemVer.

## [Non publié]

### Ajouté — attribution depuis les cours, 2026-12-12 (D227)
- Sur la page d'un module publié, le responsable plein trouve « Leçons et attributions » : leçons dans l'ordre, questionnaires disponibles et leur portée, suivi par leçon, et les actions « Consulter », « Attribuer », « Attribuer les leçons sélectionnées », « Attribuer ce module », « Suivre les attributions ».
- Un seul formulaire pour attribuer depuis la fiche d'un routier, une leçon ou un module : plusieurs leçons, un ou plusieurs routiers, échéance commune ou par travail, consigne, puis vérification des destinataires (éligibles et bloqués, avec motif) avant confirmation. Un nouvel envoi ne crée jamais de doublon.
- Nouvelle page « Travaux attribués » (menu Routiers) : filtres par module, leçon, routier et état, synthèse, prolongation, annulation, accès aux copies.
- « Mes leçons à travailler » regroupe les leçons par module, dans l'ordre, avec la prochaine leçon conseillée et « Continuer ma révision » ; aucune leçon n'est verrouillée.

### Vérification — 2026-12-12
- Lint, types, tests unitaires (web 334, API 228) et build : réussis. Intégration sur PGlite : `assignments.int-spec.ts` 12/12 (dont 4 cas D227) ; 3 échecs dans `evaluations` et `http-routes`, sur des requêtes simultanées (connexions entremêlées propres à PGlite, voir 2026-12-11). À rejouer sur PostgreSQL 18 réel.

### Corrigé — sauvegardes R2 pendant un déploiement, 2026-12-11 (D226)
- La sauvegarde lancée par `deploy.sh` utilise le rclone de TESLA (`/opt/rclone-tesla`, `TESLA_RCLONE_DIR`) comme les sauvegardes planifiées : plus d'erreur `501 NotImplemented` de R2 avec le rclone 1.60 d'Ubuntu.
- Le test des sauvegardes (`backup-scripts.test.sh`) garde son rclone simulé prioritaire via `TESLA_RCLONE_DIR`, y compris sur un serveur où `/opt/rclone-tesla` existe.

### Ajouté — travaux attribués et fiches médicales, 2026-12-11 (D224, D225)
- **Leçons attribuées** : depuis la fiche d'un routier, le responsable plein attribue une leçon et un questionnaire publiés, avec une date limite et une consigne ; il peut prolonger l'échéance ou annuler, avec historique.
- **Mes leçons à travailler** (menu Mon parcours) : les travaux du routier, échéance la plus proche d'abord, avec « Étudier » et « Passer l'évaluation » ; une copie envoyée après l'échéance est conservée et peut être remise après prolongation.
- Notifications d'attribution, de changement d'échéance, d'annulation et rappel 48 h avant l'échéance.
- **Fiches médicales** (menu Routiers, responsable plein seul) : liste des routiers et des chefs avec l'état de leur fiche, consultation en lecture seule, chaque consultation enregistrée ; jamais conservées sur l'appareil.

### Corrigé — parcours et accessibilité, 2026-12-11 (D223)
- Une expédition ne mélange plus les exercices d'une étape en cours de route et retrouve sa place après une republication du module.
- Passer une étape ne la compte plus comme faite.
- La position de lecture est propre à chaque compte et à chaque leçon.
- La fin d'une leçon n'est annoncée « enregistrée » qu'après confirmation ; une erreur se signale et peut être relancée.
- L'accueil propose « Continuer ma révision » vers la prochaine leçon non lue.
- Modes cérémonie et chant collectif : le focus reste dans la vue et revient à son origine ; Espace et flèches n'interceptent plus les boutons.
- Cartes mémo lisibles par lecteur d'écran ; le jeu de mémoire ne recache plus les cartes au bout de 900 ms.
- Champs obligatoires annoncés ; titre de question correctement associé dans les évaluations ; défilement sans animation quand l'appareil le demande.

### Vérification — 2026-12-11
- Intégration exécutée sur PGlite (PostgreSQL 17 embarqué, Docker indisponible) : 12 échecs dans des suites existantes, tous dus à PGlite (requêtes concurrentes entremêlées sur une seule connexion : `portal "" does not exist`, `unnamed prepared statement does not exist` ; collation ICU `fr-x-icu` absente). À rejouer sur PostgreSQL 18 réel avant fusion.

### Ajouté — excellence immersive, 2026-11-25 (D204–D209)
- **Expéditions** : un module se parcourt comme une aventure guidée (haltes, exercices tirés du texte, L'Ascension, synthèse), à son rythme, avec reprise exacte et sans réseau.
- **Enquêtes** : un nouveau jeu où l'on rassemble des indices vérifiés pour résoudre une énigme ; solution toujours accessible.
- **Frises** : les remises en ordre datées deviennent des frises, les dates se révèlent à la vérification.
- **Carte d'aventure illustrée** : le module se lit comme un sentier dans un paysage ; la vue liste reste disponible.
- **Favoris et notes personnelles** depuis le lecteur, privés, retrouvés dans le carnet, utilisables hors ligne.
- **Éditeur** : aperçu et désactivation des exercices tirés du texte ; difficulté facultative ; formulaire d'enquête.

### Corrigé — fiabilité, 2026-11-25 (D204)
- Une activité interrompue reprend exactement (question, réponses, saisies, indices), après actualisation ou fermeture.
- Un résultat terminé est enregistré sur l'appareil avant son envoi et renvoyé automatiquement ; plus de limite de 50 résultats en attente.
- Un identifiant de tentative réutilisé avec un autre contenu est refusé explicitement.
- Les prières et textes officiels ne sont plus jamais notés ni « maîtrisés » ; les mises en situation non plus.
- Salle des défis : plus de défilement horizontal à 320 px ; un seul jeu mis en avant.
- Parcours des routiers : une étape à la fois sur téléphone (plus de colonnes coupées).

### Ajouté — référentiel scout, 2026-11-25 (D220–D222)
- **Référentiel scout** (menu Cours) : prières, cérémonies et textes de référence, avec recherche ; seules les rubriques contenant une ressource publiée apparaissent.
- **Cérémonial de la Route** : les neuf cérémonies transcrites fidèlement, une fiche chacune, lecture intégrale, mode « Mon rôle », préparation personnelle et mode cérémonie (grand texte, écran allumé si possible, reprise de la position).
- **Prière scoute** et mémorisation facultative (révéler, compléter, remettre en ordre), sans chronomètre ni score.
- **Enregistrements audio** dans les leçons : lecteur, vitesse, paroles intégrales ou synchronisées qui défilent avec la voix, mode chant collectif, écoute hors ligne si autorisée ; atelier de synchronisation pour l'encadrement (marquage pendant l'écoute, import LRC/WebVTT/SRT).
- Gestion des rubriques et rangements (encadrement) ; droits de diffusion obligatoires avant soumission d'un enregistrement.

### Ajouté — parcours des routiers, 2026-11-25 (D203)
- **Parcours des routiers** (encadrement) : chaque routier dans la colonne de son étape, avec la date de son prochain passage, la mention « Ancien » si son parcours antérieur est reconnu et son rattrapage en cours ; les fiches sans date de naissance apparaissent en tête. Accessible depuis Routiers et depuis l'accueil.

### Corrigé — fiabilité de l'entraînement, 2026-11-24 (D201, D202)
- Un même résultat renvoyé (réseau, file hors ligne, double envoi, deux appareils) n'est plus compté plusieurs fois.
- Un résultat obtenu sur une ancienne version d'une activité est conservé sans être recorrigé ni compté ; l'écran le dit.
- Plus aucune perte silencieuse : chaque issue est annoncée (enregistré, en attente, à réessayer, non compté) avec « Réessayer » quand c'est utile.
- Les badges obtenus restent acquis ; « Persévérance » récompense une réussite après de vraies difficultés ; « Retour sur les traces » n'est plus perdu après une erreur.
- Les parties en cours ne sont plus partagées entre comptes sur un même appareil ; elles reprennent après fermeture ou changement de jour.
- Une leçon renommée reste marquée comme lue ; les révisions d'exercices retirés ne bloquent plus les autres.
- L'Ascension et le défi express ne sont plus proposés sans contenu suffisant.

### Modifié — jeux, 2026-11-24 (D202)
- L'Ascension : paysage de savane, étapes nommées, jokers plus lisibles, réponses prises en compte dans les révisions.
- Jeu de mémoire et salle des défis : identité visuelle propre ; parties plus variées.

### Ajouté — expérience immersive, 2026-11-24 (D194–D200)
- **Défis** : une nouvelle rubrique pour s'entraîner librement (défi express, vrai ou faux, cartes de mémorisation, jeu de mémoire, texte à compléter, remise en ordre, L'Ascension, associations, mises en situation), à partir des seuls contenus publiés. On peut se tromper et recommencer ; rien n'a de valeur officielle.
- **Activités dans les leçons** : l'encadrement peut insérer une activité d'entraînement dans une leçon (menu « Bloc pédagogique »), avec un aperçu immédiat ; elle suit le circuit d'approbation du module. Les prières et textes cités, les listes numérotées et les encadrés « À retenir » donnent aussi des exercices de mémorisation, sans modifier le texte.
- **Lecteur** : lecture sans menu ni barre, mode « Découverte » (une séquence à la fois) ou lecture intégrale, sans perdre sa place ; fin de halte avec la suite.
- **Carnet** : XP et badges attribués par le serveur, une seule fois, sans lien avec l'étape, les résultats ou les acquis ; notions à revoir (révisions espacées).
- **Confort** (Mon profil) : réduire les animations, sons (désactivés par défaut), vibrations.

### Modifié — accueil et navigation des apprenants, 2026-11-24 (D199, D200)
- Accueil : une aventure à reprendre en une action et au plus une suggestion, au lieu d'un tableau de bord.
- Page d'un module : sentier des haltes (vue liste disponible), une seule action principale, téléchargements regroupés dans « Plus ».
- Barre inférieure : Accueil, Cours, Défis, Parcours (ou Évaluations pour l'adulte), Plus ; les évaluations officielles du routier sont rangées dans « Mon parcours ».

### Ajouté — annonce du passage d'étape, 2026-11-24 (D193)
- Le routier et le responsable plein sont prévenus quand le routier entre dans une nouvelle étape du parcours (fenêtre « Notifications », e-mail si configuré). Ce n'est jamais une cérémonie.

### Ajouté — alerte et rappels de rattrapage, 2026-11-23 (D192)
- Le bandeau de rattrapage signale « Échéance proche » (7 jours avant l'échéance, référentiel `2026.3`) et « Échéance dépassée ».
- Rappels automatiques au routier et au responsable plein : fenêtre « Notifications » à l'arrivée sur la plateforme, et e-mail si l'envoi est configuré.

### Corrigé — fiabilité de la progression, 2026-11-23
- Les indicateurs « Parcours de la communauté » ne comptent plus les rattrapages des routiers sortis ou désactivés et suivent les mêmes critères que la fiche ; nouveau compteur « Rattrapages à réexaminer ».
- La décision sur un rattrapage revérifie la fonction de responsable plein au moment de l'enregistrement.
- Le traitement quotidien continue après une fiche en erreur et signale l'échec.

### Modifié — fiche médicale pour tout le monde, 2026-11-17 (D191)
- Les adultes (routiers sortis de la branche compris) et l'administrateur ont désormais leur fiche médicale (Paramètres du compte), comme les routiers et l'encadrement.
- Chacun ne voit toujours que la sienne ; l'administrateur n'a aucun accès à celle des autres.

### Modifié — routier sorti de la branche considéré comme adulte, 2026-11-17 (D190)
- Le jour de ses 21 ans, le compte du routier passe automatiquement au rôle « Adulte (apprenant) » lors du traitement quotidien ; les sorties déjà enregistrées sont aussi converties.
- Il peut de nouveau composer : toutes les évaluations publiées, sans condition d'étape ni de rattrapage, comme un adulte.
- Sa fiche, son matricule, ses résultats, acquis et son historique sont conservés ; il n'apparaît plus dans la distribution collective.

### Ajouté — référencement et métadonnées, 2026-11-17 (D189)
- L'accueil public et la page de connexion peuvent apparaître dans les moteurs de recherche ; toutes les autres pages restent exclues.
- Fichiers `robots.txt` et `sitemap.xml`, adresse canonique, données structurées de la communauté.
- Aperçu soigné lors du partage d'un lien (WhatsApp, Facebook, X…) : titre, description et image aux couleurs de la communauté.

### Sécurité — Next.js 16.4.6, 2026-11-17
- Next.js et `eslint-config-next` passent de 16.4.3 à 16.4.6 : correction de deux vulnérabilités modérées de fuite de cache (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8).

### Modifié — actes du responsable plein sans validation, 2026-11-17 (D188)
- Le responsable plein publie directement ses modules et questionnaires : « Publier » remplace « Envoyer pour validation ».
- Il publie le résultat d'une copie en un seul geste, sans « valider la note » puis « publier ».
- Sa proposition d'acquis est une validation officielle immédiate (« Valider un acquis »).
- Il corrige une fiche (routier ou adulte) sans motif ni case de confirmation ; la correction reste journalisée.
- Rien ne change pour les envois des autres membres de l'encadrement ni pour l'administrateur.

### Ajouté — préparation de l'hébergement du web sur OVH, 2026-11-17 (D187)
- Mode de déploiement `WEB_HOSTING=ovh` : l'application web et l'API tournent sur le serveur OVH ; l'adresse `nikola-tesla-academie.vercel.app` ne change pas, Vercel ne fait plus que relayer.
- Aucune réinstallation de l'application ni nouvelle connexion attendue : même adresse, même service worker, même manifeste, données locales conservées.
- Retour arrière vers l'hébergement Vercel en une opération, sans effet sur les données.
- Non déployé : la bascule attend la vérification du serveur, un essai en prévisualisation et l'autorisation du responsable (`docs/operations/migration-ovh/`).

### Modifié — lien d'activation de compte, 2026-11-17 (D186)
- Un lien d'activation (et son code de secours) reste valable 7 jours (`ACTIVATION_LINK_TTL_DAYS`) au lieu de 72 heures ; il ne sert toujours qu'une fois.
- Les liens de réinitialisation du mot de passe gardent leur durée (72 h émis par l'encadrement, 60 min en libre-service).
- Lien non utilisé à temps : bouton « Nouveau lien d'activation » sur la fiche du routier ou de l'adulte (administrateur et plein, compte pas encore activé), en plus d'Administration › Comptes ; l'ancien lien est révoqué.
- La fiche indique « En attente d'activation » pour un compte rattaché pas encore activé.
- Compte déjà activé mais mot de passe inutilisable (jamais connecté, oubli) : le même bouton devient « Réinitialiser le mot de passe » sur la fiche et émet un lien de réinitialisation (72 h).

### Ajouté — apprenants adultes, 2026-11-16 (D185)
- Page « Adultes » (encadrement et administrateur) : liste, inscription (nom, prénoms, sexe) par l'administrateur ou le plein, fiche réduite (identité, compte, évaluations) et correction motivée.
- Compte « Adulte (apprenant) » créé par invitation et rattaché à la fiche adulte ; le plein gère aussi ces comptes.
- Un adulte lit les cours et passe toutes les évaluations publiées, sans condition d'étape ; ses copies sont corrigées et ses résultats publiés comme ceux des routiers ; accueil, onglets (Accueil, Cours, Évaluations) et « Mes résultats » dédiés.
- Aucune donnée de la Route pour un adulte (étape, équipe, rattrapage, acquis, dérogation, observation, sortie) ; exclu des listes et statistiques des routiers.
- Migration additive `20261121090000_learner_kind_adults` (type de fiche, rôle, contrainte et déclencheurs de protection).

### Ajouté — installation de l'application, 2026-11-16 (D184)
- À l'ouverture d'un lien dans le navigateur, une fenêtre propose d'installer l'application : bouton « Installer » sur Android, Chrome et Edge ; étapes « Partager → Sur l'écran d'accueil » sur iPhone et iPad ; ouverture dans Safari ou Chrome depuis le navigateur intégré d'une autre application (Facebook, Instagram…).
- Entrée « Installer l'application » dans le menu, uniquement dans le navigateur (jamais dans l'application installée).
- « Plus tard » jusqu'à la fermeture de l'onglet ; « Elle est déjà installée » sur iPhone ; jamais dans l'application installée, sur un lien d'activation ou de réinitialisation, ni pendant une évaluation.
- iOS : ouverture en plein écran rétablie sur les versions antérieures à 16.4.

### Ajouté — sexe du routier, 2026-11-16 (D183)
- Champ « Sexe » (Garçon ou Fille), obligatoire à l'inscription d'un routier, affiché sur sa fiche ; il se corrige avec un motif journalisé et ne se retire pas. Les fiches existantes se complètent depuis « Modifier ».
- Migration additive `20261120090000_scout_sex`.

### Corrigé — logo hors connexion, 2026-11-16
- Le logo s'affiche hors connexion à toutes les tailles (connexion, page de secours, en-tête, menu latéral) : il est servi sous l'adresse préchargée par le service worker au lieu d'une copie optimisée par taille, jamais garantie en cache. Recette `apps/web/test/logo-hors-ligne.browser.mjs`.

### Modifié — refonte mobile : navigation et leçons, 2026-11-16 (D182)
- Barre de navigation inférieure pour tous les comptes sur téléphone et tablette (routier : Accueil, Cours, Parcours, Plus ; encadrement : Accueil, Routiers, Cours, Plus) ; menu « Plus » en feuille basse ; menu hamburger supprimé.
- Sidebar desktop repliable, bouton à côté du logo.
- « Ajouter une leçon » accessible directement (téléphone, liste des modules, module en ligne via une version de travail explicite) ; « Nouvelle version » devient « Modifier le contenu ».
- Lecture : reprise retrouvée après une nouvelle version publiée ; ancien lien de leçon expliqué.
- Routiers sur téléphone : recherche et filtres repliables, une ligne tactile par routier (étape, équipe) ; fiche plus compacte.
- Recettes `refonte-mobile.browser.mjs` (Chromium et WebKit) et `accessibilite.browser.mjs` (axe-core, WCAG 2.2 AA) ; recettes du référentiel d'âge et du profil mises à jour (D176, D177, D181).

### Ajouté / modifié — parcours officiel des routiers, 2026-11-16 (D181)
- Un routier actif a toujours une étape : date de naissance obligatoire à l'inscription, étape proposée par le serveur, inscription bloquée et expliquée si l'étape est indéterminable ; la date ne peut plus être retirée.
- Parcours antérieur : le responsable plein reconnaît les étapes accomplies avant l'arrivée (inscription ou fiche), avec date facultative, observation et révocation motivée ; les rattrapages de ces étapes ne sont plus exigés, sans acquis fabriqué.
- Frise « Mon parcours » (reconnue, période terminée, en cours, à venir) et indicateurs séparés.
- Lecture libre de tous les cours publiés, y compris pendant un rattrapage ; seules les évaluations attendent (« Évaluation après rattrapage »).
- Fiches sans étape signalées « À régulariser » ; diagnostic `npm run diagnose:stages -w @tesla/api` (lecture seule).
- Migration additive `20261119090000_prior_stage_recognitions`.

### Modifié — mot de passe unique hors connexion, 2026-11-15 (D180)
- Le mot de passe du compte ouvre les données préparées sur l'appareil, en ligne comme hors connexion : plus de phrase locale. Case « Utiliser aussi cet appareil sans connexion » à la connexion.
- Changement ou réinitialisation du mot de passe : données de l'appareil reprotégées à la connexion suivante, sans perte ; conversion unique des anciens coffres à phrase.
- « Cet appareil » : liste des appareils préparés, retrait d'un appareil perdu (données illisibles à sa reconnexion), effacement expliqué.
- Hors connexion : un seul champ « Mot de passe » (« Vous utilisez Nikola Tesla Académie hors ligne. »), attente croissante après des échecs ; verrouillage après 2 h d'inactivité, verrouillage manuel durable.
- API : `/auth/offline-devices` (migration additive `20261118090000_offline_devices`).

### Ajouté — refonte de l'éditeur pédagogique, 2026-11-15 (D178, D179)
- Éditeur de module en sections libres : Présentation (informations complémentaires repliées), Contenu, Vérification (points bloquants, conseils, accès direct), Soumission (récapitulatif, conséquences) ; action principale selon la situation.
- Espace de rédaction à deux zones (liste des leçons et rédaction ; panneau repliable sur mobile), réorganisation au clavier.
- Enregistrement automatique des leçons avec brouillon local, états (enregistré, hors connexion, échec, conflit) et reprise après fermeture ; conflit jamais résolu sans décision.
- Blocs pédagogiques (Objectifs, À retenir, Exemple, Activité pratique, Question de réflexion, Référence).
- Image de leçon depuis l'appareil (format, taille, aperçu, description obligatoire) ; lecture ouverte après publication.
- Aperçu ordinateur / téléphone ; motif de correction affiché pendant toute la reprise.

### Modifié — publication et évaluations, 2026-11-15
- Retour du responsable (motif, version, auteur, date, action) mutualisé pour les modules et les questionnaires, rappelé pendant la reprise de rédaction (`CorrectionNotice`).
- « Soumettre » devient « Envoyer pour validation » ; le questionnaire affiche un récapitulatif (questions, points) et les conséquences avant l'envoi ; « Demander les corrections » remplace « Renvoyer ».

### Ajouté — rattrapages par étape et verrou des cours, 2026-11-06 (D177)
- Délai de rattrapage de 21 jours par étape (référentiel `2026.2`, colonne `catch_up_delay_days`, migration `20261117090000_catch_up_delay_days`) ; étapes rattrapées dans l'ordre du parcours.
- Pendant un rattrapage, le routier n'ouvre que ses modules à rattraper : autres cours, fichiers, études et évaluations fermés (sauf dérogation du responsable) ; bandeau d'échéance sur « Mes rattrapages », le parcours et la bibliothèque.
- Écran « Référentiel d'âge » : délai par étape en jours.

### Ajouté — progression automatique et exception de secours, 2026-11-06 (D176)
- Référentiel d'âge `2026.2` : Noviciat (18 ans → 18 ans + 1 mois), Apprentissage (→ 19 ans), Compagnonnage (19 → 20 ans), Préparation au Départ routier (20 → 21 ans), sortie le jour du 21e anniversaire. `2026.1` conservé.
- Correction exceptionnelle et temporaire de l'étape par le responsable plein (fiche routier, section « Supervision de la progression ») : aperçu, motif, dates, confirmation, levée motivée, historique ; migration `20261116090000_stage_overrides`.
- Échéances de rattrapage jamais rétroactives (arrivée, publication du module, mise en vigueur du référentiel).

### Modifié — confidentialité de la progression, 2026-11-06 (D176)
- Référentiel d'âge et explications du calcul réservés au responsable plein (menu, API, préparation hors ligne) ; version du référentiel et motifs détaillés des rattrapages retirés des réponses des autres profils.
- Étape `DEPART_ROUTIER` affichée « Préparation au Départ routier ».
- Un routier sorti de la branche ne déclare plus d'étude ; seules les études antérieures à la sortie restent enregistrables par l'encadrement.

### Modifié — sobriété de l'interface, 2026-11-06
- « Mon profil » : identité, progression et connexion regroupées ; section « Sessions ouvertes » retirée de l'interface (sécurité des sessions inchangée côté API) ; plus de titre en double sur mobile (D174).
- Fiche médicale : mentions « facultatif » et textes répétés supprimés ; champs affichés directement ; confidentialité en une phrase.
- Accueils : blocs vides masqués, files d'attente non vides seulement, doublons (activités, effectif, répartition par étape, carte « Modules avec images ») retirés ; indicateurs sur deux colonnes en mobile.
- Progression : « étape officielle décidée par le responsable » (contraire à D173) retirée ; dates et mentions techniques du calcul simplifiées.
- Modules, évaluations, espaces administratifs et activités : descriptions décoratives, badges redondants et précisions de messages supprimés ; avertissements, consignes et règles préventives conservés.
- Recette hors ligne réalignée sur la fiche de séance en onglets (D172) et la confirmation d'abandon.
- Fiche routier : étape affichée une seule fois ; ancien historique d'étape regroupé dans « Historique ».
- Évaluation : « Voir ma copie » remplace un libellé d'état sur le bouton principal.

### Ajouté — saisie du référentiel d'âge, 2026-11-06
- Écran « Référentiel d'âge » : le responsable plein crée un brouillon (prérempli depuis la version applicable) puis le met en vigueur avec une date et une confirmation explicites ; l'étape de chaque routier est alors recalculée (D175).
- Périodes contrôlées : une par étape, fin après début, aucun chevauchement, début avant la sortie de la branche.
- Droits du plein revérifiés au moment de l'écriture, comme pour les autres décisions officielles.

### Corrigé — interface, 2026-11-06
- « Soumissions » : toutes les versions suivies sont listées (plus de troncature à 100 modules).

### Modifié — profils protégés et progression automatique, 2026-11-06
- L'étape d'un routier est **calculée selon l'âge** et le référentiel en vigueur, partout dans l'application ; le changement manuel d'étape est supprimé (D173). « Étape non déterminée » si une donnée ou une règle manque.
- Données administratives (nom, prénoms, matricule, date de naissance, date d'entrée) : gérées par l'administrateur ou le responsable plein en fonction pour les routiers, par l'administrateur seul pour les chefs ; correction motivée, confirmée et journalisée ; aperçu des conséquences d'une date de naissance corrigée.
- Droits du responsable plein revérifiés au moment de chaque écriture : un remplacement concurrent ne peut pas être contourné.
- « Mon profil » en lecture seule et en sections (identité, informations Route, progression, compte) ; date d'entrée facultative, jamais préremplie.
- Rattrapages : position par rapport à l'arrivée, statut « À réexaminer » ; modules de l'étape, à rattraper et acquis présentés séparément.
- Migration additive `20261115090000_computed_stage_admin_profiles`.

### Ajouté — import Excel du programme annuel, 2026-11-05
- Import d'un classeur `.xlsx` depuis « Programme annuel » : feuille, colonnes reconnues ou associées à la main, anomalies localisées, prévisualisation sans écriture, rapprochements à décider, séances protégées et absentes signalées, confirmation transactionnelle liée à l'empreinte, historique des imports (D172). Import Markdown conservé en option secondaire.
- Contenus prévus par catégorie (Novices, Aspirants, Compagnons, Confirmés) pour une même séance ; format, observations, statut et effectif du fichier conservés comme informations.
- Fiche de séance « Prévu / Réalisé » : date initiale et effective, programme prévu, réalisation (responsable effectif, objectifs atteints, décisions et suites), présences, comparaison, historique.
- Création d'une année et période du programme par le responsable.
- Migration additive `20261114090000_programme_excel_import`.

### Corrigé — gestion des modules V2, 2026-11-05
- Tri par titre selon l'ordre alphabétique français (collation ICU `fr-x-icu`).
- Tableau sans défilement interne de 768 à 1440 px ; contrôles de filtre sur deux lignes jusqu'à 1400 px.

### Ajouté — gestion des modules V2, 2026-11-04
- « Tous les modules » : recherche serveur (titre, code, résumé, thème, auteur, sans accents), filtres combinables, vues rapides, pastilles, tri et pagination serveur, état dans l'URL, indicateurs compacts, tableau et cartes mobiles, menu d'actions (D171).
- Suppression individuelle d'un brouillon jamais soumis (leçons comprises) ou abandon de la version de travail d'un module publié ; confirmation, audit, aucune suppression par lot. Migration `20261113090000_delete_module_drafts`.

### Modifié — fiche médicale, 2026-11-03
- Formulaire en quatre sections numérotées (informations personnelles, contacts d'urgence, informations de santé, consignes complémentaires) avec aides à la saisie ; champs facultatifs repliés tant qu'ils sont vides ; suppression confirmée par dialogue ; alerte avant de quitter avec des modifications non enregistrées (D170).
- PDF A4 réorganisé dans le même ordre : encadré des contacts d'urgence, identité sur deux colonnes, date de mise à jour en tête. Aucun champ ni chiffrement modifié.

### Ajouté — refonte UI/UX, 2026-11-03
- Statistiques en graphiques (Recharts 3.10.1, seule nouvelle dépendance, chargée par cette page uniquement) avec tableau des valeurs accessible (D169).
- Programme annuel : synthèse, calendrier mensuel et chronologie des séances ; import Markdown replié en bas de page.
- Composants partagés : `StatCard`, `ChartCard`, `ProgressBar`, `Stepper`, `Disclosure`, `SearchInput`, `ProgrammeCalendar` ; utilitaires `formatMonth`, `formatBytes`, `useDebouncedValue`, `lib/calendar.ts`.
- Documentation : [UI_UX_AUDIT.md](docs/audits/UI_UX_AUDIT.md), [UI_UX_DESIGN_SYSTEM.md](docs/architecture/UI_UX_DESIGN_SYSTEM.md), [UI_UX_IMPLEMENTATION_PLAN.md](docs/chantiers/UI_UX_IMPLEMENTATION_PLAN.md), [UI_UX_TEST_REPORT.md](docs/audits/UI_UX_TEST_REPORT.md).

### Modifié — refonte UI/UX, 2026-11-03
- Activités, présences, détail d'activité, progression, compétences et activités personnelles alignés sur le design system (états, dates, champs étiquetés, pagination).
- Menu : intertitres « Organisation », « Référentiels » et « Décisions » ; « Référentiel de compétences » devient « Compétences ».
- Files d'approbation des modules et des questionnaires : onglets accessibles au clavier.

### Corrigé — refonte UI/UX, 2026-11-03
- Confirmation avant le retrait d'une ressource ou d'un collaborateur d'un module.
- Alerte du navigateur avant de quitter une évaluation avec une réponse non enregistrée.
- Titre d'onglet des pages d'organisation (« Suivi et validation » auparavant).

### Ajouté — Node.js 22 isolé sur le VPS OVH, 2026-11-03
- `TESLA_NODE_DIR` (défaut `/opt/node22/bin`, option `bootstrap.sh --node-dir`) : `npm ci`, Prisma, builds, services systemd et commandes ponctuelles sur le Node.js 22 de TESLA ; `/usr/bin/node` (Node.js 20 des autres applications) jamais utilisé ni modifié (D168).
- `deploy/scripts/exec.sh` : commande ponctuelle (premier administrateur, `prisma migrate status`, seeds, audit) avec l'environnement de l'instance et le Node.js de TESLA.
- `bootstrap.sh` n'installe plus de paquet `nodejs` ; `deploy.sh` vérifie la version et refuse des unités installées sur un autre `node`.

### Ajouté — déploiement Vercel + OVH, 2026-11-03
- Web sur Vercel avec relais même origine `/api/v1` (`apps/web/src/lib/api-proxy.ts`, `apps/web/vercel.json`) ; API seule sur le VPS (`WEB_HOSTING=vercel`, D167).
- Vhost `deploy/nginx/tesla-api.conf` (adresse client authentifiée par secret partagé, 503 JSON) ; `deploy/scripts/common.sh` ; test `deploy-scripts.test.sh` ; guide [DEPLOYMENT_VERCEL_OVH.md](docs/operations/DEPLOYMENT_VERCEL_OVH.md).

### Modifié
- Racine de déploiement `/var/www/tesla` (au lieu de `/opt/tesla`), ACME et maintenance compris ; services isolés des autres dossiers de `/var/www`.
- `bootstrap.sh` adapté à un VPS partagé : ports vérifiés, Node.js et PostgreSQL existants conservés, site Nginx par défaut jamais supprimé, UFW et journald seulement sur option, `nginx -t` en échec sans effet.
- `deploy.sh` / `rollback.sh` : verrou, garde-fous de suppression, mode API seule.

### Corrigé
- Hors ligne : une page d'encadrement ouverte par un routier sur un appareil où elle n'a jamais été préparée renvoie à l'accueil au lieu du repli « Page non disponible » (recette offline-first, étape 24).

### Supprimé
- `deploy/logrotate/tesla` (motif sans effet, doublon de `/etc/logrotate.d/nginx`).

### Ajouté — évaluations collectives, inscription sur invitation et sécurité des comptes, 2026-11-02
- Distribution collective depuis un module : cours en PDF commun, copies d'évaluation pour plusieurs routiers (filtres compte, équipe, étape, sélection manuelle), préparation idempotente, PDF collectif et ZIP (D163).
- Saisie des copies papier par tout l'encadrement (provisoire, reprise, progression, récapitulatif, transmission) ; « Saisir les réponses » sur la fiche routier ; bascule au papier d'une tentative en ligne (D164).
- Inscription privée : page `/inscription` (lien ou e-mail + code de secours), `/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe` ; formulaire commun de choix du mot de passe ; liens « Mot de passe oublié ? » et « Activer mon compte » sur la connexion (D162, D166).
- Envoi SMTP facultatif des liens (dépendance `nodemailer` 10.1.7) ; récupération administrée sans SMTP.
- Migration additive `20261112090000_paper_transmission_activation_codes`.

### Modifié
- **Correction, corrigé, barèmes et notes non publiées réservés au responsable plein** (D161), y compris corrigé et grille PDF et résultats agrégés d'un questionnaire ; l'encadrement voit les copies expurgées.
- Limitation persistante : politique centralisée, comptage atomique des requêtes, `Retry-After`, nouvelles portées (récupération, codes, renvoi, lots, documents) (D165). Mots de passe trop courants refusés.
- Pages de compte jamais conservées par le service worker (`v5`), `Referrer-Policy: no-referrer`.

### Ajouté — Entreprise routière et domaines d'action, 2026-11-02
- `NT-ROUTE-M09` « L'Entreprise routière » réécrit en guide complet (13 leçons) d'après le Guide de l'Entreprise Nikola Tesla, la fiche technique n° 7, l'ossature de rédaction et le manuel SAPF-Route : comprendre, choisir (grille sur 30, procès-verbal), préparer, rédiger les 15 parties du dossier, budget et financement, réaliser, évaluer et transmettre, étude de cas externe (TDR du CAFDR), boîte à outils.
- `NT-ROUTE-M10` : exactement dix leçons, une par domaine (définition, objectif éducatif, intérêt pour la société, exemples signalés, compétences, domaines proches, précautions, réflexion).
- Neuf fiches pratiques imprimables (PDF A4) sur la page du module de l'Entreprise.
- Questionnaires M09 et M10 refaits (12 questions chacun, mises en situation) : 143 questions préparées.
- `pedagogy:audit` contrôle les dix domaines ; encadrés « Exemple » et « Précautions particulières » à la lecture.

### Ajouté — finalisation du catalogue pédagogique, 2026-11-02
- Les 8 leçons vides du catalogue sont rédigées (« Loi, principes et vertus », « La méthode scoute », « Initiation au Morse ») ; nouvelle leçon « La cérémonie d'accueil » ; leçons trop minces étoffées d'après le manuel SAPF-Route.
- Questionnaires d'entraînement enrichis : 139 questions (8 à 11 par module) avec leçon de référence, niveau et explication dans le corrigé.
- Vérificateur pédagogique `npm run pedagogy:audit` (rapport lisible ou `--json`, classes A à F, code de sortie bloquant) ; la mise en service refuse un module portant une anomalie bloquante.
- Révision tracée des brouillons importés intacts : `npm run db:seed:pedagogy -- --mettre-a-jour` ; migration additive `20261111090000_module_source_revisions`.
- Lecture : encadrés « À retenir », « Pour réfléchir », « Application pratique » et références en pied de leçon.
- Recette navigateur du catalogue publié (`apps/web/test/catalogue-lecture.browser.mjs`).

### Modifié — 2026-11-02
- « Base du scoutisme » : coquilles et faits vérifiés corrigés (original conservé en note), codes Morse des abréviations recomposés depuis l'alphabet ; « La méthode scoute » recommandée au Noviciat, « Initiation au Morse » classé Complémentaire.

### Ajouté — préparation au déploiement OVH, 2026-11-02
- Installation serveur reproductible `deploy/scripts/bootstrap.sh` (Ubuntu 24.04) et guide unique [docs/operations/DEPLOYMENT.md](docs/operations/DEPLOYMENT.md).
- Alertes d'exploitation (contrôle de santé, traitement quotidien, sauvegarde) vers `ALERT_URL` ; page de maintenance pendant les redémarrages.
- « Phrase oubliée ? » dans « Cet appareil » ; alerte si le navigateur a effacé les données locales ; « Reprendre la lecture » sur la page d'un module.
- CI : job `ops` (shellcheck, sauvegardes, `nginx -t`) et balayage de l'interface à sept largeurs.

### Modifié — 2026-11-02
- L'approbation d'un module importé portant des points « à vérifier » exige leur acquittement ; `pedagogy:release` exige `--notes-verifiees`.
- Le retour arrière ne vise que des versions saines ; une version en échec n'est plus conservée sans limite.
- Nouvelle variable recommandée `ALERT_URL` ; `FILES_BACKUP_*` obligatoires dès que le stockage R2 est actif.

### Corrigé — 2026-11-02
- Une obligation de rattrapage sur un module qui n'est plus obligatoire ouvrait encore l'évaluation.
- Remise hors ligne possible après l'échéance de la réservation ; coupures réseau consommant les essais de synchronisation ; synchronisations simultanées depuis plusieurs onglets.
- Configuration Nginx refusée par nginx 1.24 (Ubuntu 24.04) ; premier certificat impossible à obtenir.
- Purge R2 pouvant valider un fichier supprimé ; sauvegarde des fichiers ignorée sans alerte.
- Débordements horizontaux sur mobile (activité, évaluation, accueil de l'encadrement).
- Recettes navigateur et job CI `browser` cassés depuis l'application unique.

### Ajouté — stockage objet Cloudflare R2 et sauvegardes externes, 2026-11-02
- Images (PNG, JPEG, WebP, GIF) et PDF joints aux modules, envoyés directement au stockage objet (Cloudflare R2) et vérifiés par le serveur (taille, type réel, empreinte) avant de pouvoir être utilisés ; consultables par tous une fois le module publié, par les seuls rédacteurs avant.
- Nouvelles variables facultatives `R2_*` (sans elles, les fichiers sont indisponibles, le reste fonctionne) ; migration additive `20261110090000_stored_files`.
- Sauvegardes : copie vérifiée par relecture, copie locale réduite ou supprimée après vérification, contrôle d'espace disque, alerte d'échec et signal de réussite, copie chiffrée des fichiers applicatifs.

### Corrigé — sauvegardes, 2026-11-02
- `backup.sh` pouvait échouer à tort au contrôle de l'archive (`grep -q` sous `pipefail`).
- `verify-backup.sh` comptait une table gelée (`leadership_mandates`) au lieu des fonctions d'encadrement.
- `production.env.example` omettait `MEDICAL_DATA_KEY`, obligatoire en production.

### Ajouté — académie : fiches médicales, quiz, navigation, 2026-10-30
- Fiche médicale personnelle dans « Mon profil » pour les routiers et l'encadrement (pas pour le compte administrateur, technique) : création, modifications illimitées, aperçu, impression et téléchargement PDF A4 aux couleurs de la communauté, suppression ; visible du seul titulaire, chiffrée en base, jamais conservée hors ligne. Nouvelle variable obligatoire en production : `MEDICAL_DATA_KEY`.
- Réponses courtes corrigées automatiquement lorsqu'elles correspondent à une variante acceptée déclarée par l'auteur ; sinon correction humaine.
- Résultats d'un questionnaire pour l'encadrement : participation, copies, moyenne, répartition des réponses, questions souvent manquées.
- Mode jeu à paliers pour passer une évaluation (même correction que le mode classique).
- « Reprendre la lecture » sur l'accueil du routier (dernière leçon ouverte sur l'appareil).

### Modifié — navigation, 2026-10-30
- Menu en cinq rubriques (routier : Accueil, Cours, Évaluations, Mon parcours, Mon profil ; encadrement : Accueil, Routiers, Cours, Évaluations, Mon profil) et rubrique « Administration » discrète (comptes ; encadrement pour l'administrateur, dont c'est le seul travail) ; barre mobile du routier à cinq accès ; « Mon compte » devient « Mon profil ».

### Modifié — gouvernance simplifiée et application unique, 2026-10-30
- Une seule application : accueil commun (`/accueil`) et menu unique affichant les seules fonctionnalités autorisées ; plus aucun espace, rôle technique ni libellé de permission affiché.
- Le responsable plein, l'adjoint et les assistants sont désignés directement par l'administrateur depuis la page « Encadrement » (`/communaute`), visible de tous ; remplacement du plein confirmé et immédiat, historique conservé.
- Anciennes adresses redirigées (`/routier`, `/encadrement`, `/chef`, `/responsable` → accueil ; `/mandats` → encadrement).
- Hors ligne : une opération préparée par une personne qui n'est plus habilitée est rejetée au retour du réseau et conservée ; la session est relue dès qu'un droit est refusé.

### Supprimé — gouvernance simplifiée, 2026-10-30
- Mandats annuels, années scoutes, reconductions et délégations (écran, API `/mandates`, `/delegations`, `/scout-years`). Les données existantes restent en base, en lecture seule ; les mandats en vigueur ont été repris comme fonctions.

### Ajouté — bibliothèque de formation à la Route, 2026-10-30
- Catalogue initial de formation à la Route en brouillon : dix modules rédigés d'après le manuel SAPF-Route (Noviciat à Départ routier, 71 leçons) et la Prière de la Route (version rédactionnelle à valider) ; modules 01–02 repris des brouillons « Bases du scoutisme ».
- Textes fondamentaux : catégorie de module, citation d'un texte par d'autres modules sans copie, rubrique dans la bibliothèque.
- Duplication d'un module depuis l'éditeur.
- Matrice de correspondance entre le manuel SAPF-Route et le référentiel d'âge (aucune règle nouvelle codée).
- Mise en service du catalogue (commande) : brouillons vides supprimés, modules et questionnaires d'entraînement publiés au nom du responsable.
- Suppression d'un brouillon vide par le responsable (motif, journal d'audit).
- Téléchargement d'un cours en PDF aux couleurs de la communauté (logo, nom, page de garde, en-tête et pied de page).

### Ajouté — préparation à la production, 2026-10-30
- Comptes : création par l'administration technique ou par décision officielle (comptes routiers, depuis la fiche), lien d'activation ou de réinitialisation à usage unique, désactivation motivée, réactivation, fermeture des sessions ; écran « Comptes ».
- « Mon compte » : nom affiché, changement de mot de passe, sessions ouvertes.
- Installation du premier administrateur en ligne de commande (`admin:create`), sans mot de passe codé.
- Exploitation (non déployée) : systemd, Nginx, scripts de déploiement, de retour arrière, de sauvegarde chiffrée, de restauration et de contrôle de santé ; documentation de production.
- CI : intégration PostgreSQL, contrôle des migrations, recettes navigateur, audit des dépendances.

### Corrigé — préparation à la production, 2026-10-30
- Appareil partagé : le coffre local d'un autre compte est verrouillé avant toute lecture.
- Une délégation cesse avec le mandat de son titulaire.
- Boucle de redirection après expiration de session.
- La première visite ne recharge plus la page (saisie conservée).
- « Prêt pour une utilisation sans connexion » n'est plus affiché si des données manquent ; un module téléchargé n'est plus mêlé à son ancienne version.
- Une saisie hors ligne n'est plus fusionnée avec une écriture déjà envoyée (faux conflit).
- Pages de création et de modification de fiche disponibles hors ligne après préparation.
- Limitation des tentatives de connexion conservée au redémarrage.
- En-têtes de sécurité, `Cache-Control: no-store` sur l'API, journaux sans chaîne de requête, API à l'écoute locale en production.
- Date de naissance : ancienne et nouvelle valeur journalisées ; traitement quotidien refusant une date future.

### Ajouté — offline-first global, 2026-10-30
- Tesla s'ouvre et se parcourt sans Internet après une préparation en ligne (« Cet appareil ») : mêmes écrans, même navigation, données du compte chiffrées sur l'appareil.
- Saisies sans réseau, provisoires jusqu'à la synchronisation : présences, activités et comptes rendus, observations, fiches, changements d'équipe ; conflits détectés et résolus explicitement.
- Évaluations préparées passées dans leur écran habituel, avec ou sans réseau.
- Indicateur discret : hors connexion, modifications en attente, conflits, date des données, mise à jour disponible.
- API : écritures rejouables sans doublon (`x-tesla-operation-id`, table `client_operations`), versions de référence facultatives, `authorityValidUntil` dans `/auth/me`.

### Modifié — offline-first global, 2026-10-30
- Onglet « Hors ligne » supprimé ; `/telechargements` et `/synchronisation` redirigent vers `/appareil` ; `/hors-ligne` ne sert plus qu'aux pages jamais préparées.
- Coffre local ouvert à tous les rôles, un coffre par compte ; service worker `v4`.

### Modifié — sobriété des interfaces, 2026-10-29
- Plus aucun état technique (serveur, version d'API) affiché aux utilisateurs ; supervision inchangée.
- Titres et libellés de menu raccourcis, descriptions de page limitées aux règles utiles, états vides allégés.
- Tableaux de bord épurés (sous-titres, surtitres, indications redondantes) ; centre hors ligne avec statuts lisibles.
- Messages d'erreur réseau plus courts, avec l'action suivante.

### Ajouté — refonte parcours Route et mandats, 2026-10-29
- Étape théorique selon l'âge (référentiel versionné), échéances, sortie de la branche à 21 ans sans suppression d'historique, plans de rattrapage avec décision humaine.
- Fonctions plein / adjoint / assistant par mandats annuels historisés, reconductions explicites illimitées, délégations ; permissions selon la fonction en vigueur.
- Typologie des modules (découverte, étape, complémentaire ; obligation ; source officielle) et catalogue « Découvrir la Route » en brouillons.
- Écrans : responsables et mandats, mes rattrapages, référentiel d'âge, parcours sur le tableau de bord du routier et la fiche, indicateurs de parcours.
- API : `/age-rules`, `/scouts/:id/pathway`, `/me/pathway`, `/statistics/pathways`, `/catch-ups/:id/decision`, `/membership/apply-exits`, `/leadership`, `/mandates`, `/scout-years`, `/delegations` ; `GET /auth/me` expose `leaderFunction` et `permissions`.

### Modifié — refonte, 2026-10-29
- Rôles `CHEF` et `RESPONSABLE` remplacés par le rôle `ENCADREMENT` (ancien rôle conservé) ; aucun mandat attribué d'office.
- Espaces `/chef` et `/responsable` fusionnés dans `/encadrement` (redirections).
- Seed : comptes fictifs renommés, compte d'administration technique, référentiel d'âge `2026.1`.

### Modifié — accueil, connexion et animations, 2026-10-29
- Accueil : bandeau animé (halos, logo auréolé, apparition en cascade), section « Un espace pour chacun » par rôle, principes de la plateforme, pied de page.
- Connexion : panneau de marque et formulaire côte à côte sur desktop ; sur mobile, bandeau de marque et carte qui remonte. Affichage du mot de passe, indicateur de chargement, secousse de l'alerte en cas d'échec.
- Animations sur tous les écrans : entrée en cascade de chaque page, blocs des tableaux de bord, titre d'en-tête en fondu, menu latéral animé à l'ouverture et à la fermeture, groupes repliables qui se déplient en douceur, pastille et rebond de l'onglet actif du routier, lignes de tableau, alertes et états vides en fondu, retour visuel au toucher sur les boutons. Aucune dépendance ajoutée ; « réduire les animations » est respecté (délais compris).
- Composant `PasswordInput` (bouton afficher/masquer, `aria-pressed`) pour le mot de passe de connexion et la phrase locale du coffre hors ligne.

### Modifié — parcours du responsable et des chefs, 2026-10-29
- Tableaux de bord de l'encadrement recentrés sur l'action : bandeau d'accueil, actions rapides, file « À faire maintenant » d'éléments réels (titre, auteur ou routier, ancienneté, lien direct), frise de l'année construite à partir du programme ; indicateurs déplacés en bas de page.
- API : `GET /dashboard/responsable` et `GET /dashboard/chef` renvoient en plus `tasks`, `taskTotal` et `year` (ajout compatible, contrat `@tesla/shared`).
- Menu de l'encadrement allégé : groupes secondaires repliables, programme annuel dans le pilotage du chef, publications regroupées dans les référentiels du responsable.

### Modifié — navigation par rôle et stabilisation, 2026-10-29
- Plus d'écran de choix d'espace : chaque rôle arrive sur son tableau de bord après connexion, sur `/`, sur `/connexion` déjà connecté et après une session restaurée ; `?suivant=` n'est suivi que vers une page interne autorisée au rôle.
- Menu unique groupé par rôle (`lib/navigation.ts`) dans un cadre commun : sidebar desktop, menu latéral mobile, barre d'accès rapides du routier ; le responsable accède aux fonctions des chefs sans changer de menu.
- Route non autorisée : notification et retour au tableau de bord ; session expirée en cours d'usage : retour à la connexion avec la page demandée.
- Tableaux de bord refondus (KPI, files d'actions séparées contenus / personnes, répartitions par équipe et par étape, chronologie) ; titres de page en `h1`.
- Service worker `v3` (coquille hors ligne mise à jour).

### Supprimé
- `lib/spaces.ts`, `SpaceNav` et quatre composants inutilisés ; entrées « Téléchargements » et « Synchronisation » fusionnées en « Hors ligne » (URL conservées).

### Corrigé
- Erreur ESLint `no-unused-vars` dans `apps/api/prisma/seed.ts` (voir docs/audits/ESLINT_AUDIT.md).

### Ajouté — modules « Bases du scoutisme », 2026-10-29
- Seed pédagogique idempotent : quatre modules `NT-SCOUT-M01` à `M04` (21 leçons) importés en brouillon depuis « BASE DU SCOUTISME », sans approbation ni publication ; prévisualisation `npm run db:seed:pedagogy -- --dry-run` ; rapport d'écarts sans écrasement.
- Migration additive `20261102090000_module_source_imports` : auteur facultatif (création système) sur modules, versions, leçons et événements de création ; provenance en ajout seul avec notes éditoriales.
- Éditeur et révision : encart de provenance et notes éditoriales (rédacteurs uniquement) ; auteur affiché « Import système ».

### Ajouté — phase 5 (PWA hors ligne), 2026-10-29
- Coffre local IndexedDB chiffré (AES-GCM, phrase locale), téléchargement versionné et vérifié des modules publiés, lecture hors ligne avec position, suppression locale et mises à jour proposées.
- Évaluations hors ligne : réservation serveur de 24 h après contrôle d'éligibilité, saisie et reprise locales, file de synchronisation bornée, réception transactionnelle et idempotente avec revérification des droits, correction serveur, conflits et rejets motivés.
- API : `GET /modules/:slug/offline-package`, `POST /offline/evaluations/:id/prepare`, `GET /offline/attempts/:id/status`, `POST /offline/attempts/:id/sync`, `GET /me/offline-sync/status` ; migration additive `20261101090000_offline_reservations`.
- Web : `/hors-ligne` (alias `/telechargements`, `/synchronisation`), `/evaluations/[id]/preparer`, service worker `v2` ; recette Chromium et fixture fictive.

### Corrigé — phase 5
- Une page ouverte sans réseau relance désormais ses requêtes en erreur au retour de la connexion (session et menu de compte retrouvés).

### Ajouté — phase 4, 2026-10-29
- Progression et historique structuré des étapes, compétences et preuves, propositions et décisions officielles du responsable, révocation tracée ; suivi des modules étudiés, y compris papier et sans compte.
- Programme annuel : import Markdown prévisualisé et idempotent, correspondances catégories/étapes à confirmer ; activités, comptes rendus, présences groupées et historique.
- Dossier pédagogique complet, espaces personnels et tableaux de bord par rôle, statistiques réelles filtrables ; navigation et contrats partagés.
- Migration additive `20261031090000_progression_programme_activities` et tests unitaires/intégration PostgreSQL. Aucun contenu pédagogique officiel généré.


### Ajouté — phase 3 (évaluations, papier, résultats), 2026-10-29
- Modèle : questionnaires versionnés (états et triggers identiques aux modules), questions, propositions, réponses et corrections, historique des questionnaires ; colonnes de passation et révision de correction sur les tentatives (migration additive `20261030090000_evaluation_engine`, reprise des versions historiques).
- Moteur de correction déterministe partagé (`gradeObjectiveAnswer`) : choix unique, vrai/faux, choix multiples tout ou rien ou crédit partiel ; réponses libres notées par un chef.
- API : rédaction `/editor/evaluations/*`, approbation `/admin/evaluations/*`, évaluations publiées et éligibilité `/evaluations`, passation `/evaluations/:id/attempts`, `/attempts/:id/{answers,submit}`, historique `/me/attempts`, papier `/paper-attempts` (+ PDF questionnaire, corrigé, grille via pdfkit), correction `/corrections/*`, examen `/admin/attempts/*`, déblocages `/admin/waivers/*` ; Swagger.
- Web : espace chef (questionnaires, éditeur de questions, aperçu, évaluation papier en un écran, corrections), espace routier (évaluations, passation mobile, mes résultats), espace responsable (questionnaires à approuver, résultats à examiner, déblocages), compteurs du tableau de bord.
- Tests : 27 tests unitaires (contrats, moteur de correction, éligibilité), 5 tests d'intégration HTTP couvrant les deux parcours, recette navigateur (23 contrôles).

### Modifié — phase 3, 2026-10-29
- `EvaluationAttemptsService` : saisie relationnelle des réponses (remplace `recordPaperResult`/`decide`), examen par `acceptReview`/`requestCorrection` ; tests d'intégration papier de la phase 1 bis adaptés.
- Libellés : `VALIDEE` → « Résultat accepté », `REFUSEE` → « Résultat non retenu » (jamais une validation d'acquis).
- `ModuleHistory` affiche aussi les versions de questionnaires ; énumérations des tentatives isolées dans `evaluation-enums.ts` (évite un cycle d'import).
- Dépendance API : `pdfkit` 0.20.2 (+ `@types/pdfkit`).

### Ajouté — phase 2 (modules pédagogiques et publication), 2026-10-29
- Modèle : modules, versions, leçons, ressources externes, collaborateurs, historique des versions et décisions (migration additive `20261029120000_pedagogical_modules`, contraintes SQL et triggers : contenu figé hors brouillon, transitions contrôlées, une version de travail et une version publiée par module).
- API : bibliothèque `/modules` (versions publiées uniquement), rédaction `/editor/*`, approbation `/admin/modules/*` (approuver, demander des corrections, refuser, publier de façon atomique, archiver, historique) ; concurrence optimiste (`409 EDIT_CONFLICT`) ; journalisation des décisions ; documentation Swagger.
- Contrats partagés : `lessonDocumentSchema` (liste blanche du contenu enrichi), schémas des modules, transitions.
- Web : éditeur de cours Tiptap, espace chef (`/chef/modules`, création, édition, aperçu, soumissions, tableau de bord éditorial), écrans du responsable (`/administration/modules-a-valider`, révision, tous les modules, historique des publications), bibliothèque (`/modules`, détail, lecteur, version imprimable A4), navigation par rôle.
- Tests : 11 tests d'intégration HTTP des modules, tests unitaires du contenu, des transitions et des permissions ; recette navigateur des 15 critères de la phase.

### Modifié — phase 2, 2026-10-29
- Espace chef ouvert au responsable pour la rédaction ; entrées de navigation filtrables par rôle ; lien actif déterminé par la correspondance la plus précise.
- `apiSend` accepte `DELETE` ; cadre de l'application masqué à l'impression.
- Dépendances web : `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-image` (3.31.4, versions épinglées).

### Ajouté — phase 1 (authentification, équipes, routiers, observations), 2026-10-29
- Authentification : `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` ; mots de passe Argon2id ; sessions serveur (jeton haché, cookie httpOnly SameSite=Lax, Secure en production, expiration et révocation) ; limitation des tentatives ; protection CSRF (en-tête `x-tesla-csrf` + contrôle d'origine) ; garde globale.
- Routes `/teams`, `/scouts`, affectations (`/scouts/:id/teams/…`), observations (`/scouts/:id/observations`), historique pédagogique, référentiel des étapes ; documentation Swagger générée depuis les contrats Zod.
- Profil routier activable/désactivable ; observations avec niveau d'accès et historique des modifications (migration `20261028230000_scout_status_observations`).
- Journalisation (`AuditLog`) : connexions, équipes, affectations, inscription, modifications de fiche, changements d'étape, activation.
- Web : connexion réelle, protection des espaces (`proxy.ts` + vérification de session et de rôle), écrans `/administration/equipes` et `/administration/routiers` (liste, création, fiche, modification), tableaux de bord avec indicateurs réels.
- Seed : comptes de démonstration fictifs (hors production, mot de passe fourni par l'environnement).
- Tests : 16 tests d'intégration HTTP sur PostgreSQL, tests unitaires (limiteur, CSRF, Argon2id, contrats).

### Modifié — 2026-10-29
- Permissions : inscription, modification, affectation des routiers et gestion des équipes réservées au responsable ; chefs en consultation et saisie d'observations (D32).

### Modifié — 2026-10-28
- Matricule : format officiel imposé (7 chiffres suivis d'une lettre, ex. `0000001A`) dans `@tesla/shared` et en base (migration `20261028222140_matricule_official_format`).

### Ajouté — phase 1 bis (routiers, équipes, évaluations papier), 2026-10-28
- Profil routier indépendant du compte : `scout_profiles.user_id` facultatif, nom et prénom sur le profil, matricule facultatif unique et normalisé.
- Équipes et historique des affectations (une affectation ouverte, périodes sans chevauchement).
- Évaluations, versions, tentatives multimodes (`EN_LIGNE`, `HORS_LIGNE`, `PAPIER`), historique en ajout seul, dérogations.
- Code unique de tentative `NT-AAAA-NNNNNN` émis par compteur annuel transactionnel.
- Migration `20261028212208_teams_matricule_evaluation_attempts` (additive, contraintes SQL et triggers).
- Services `scouts` et `evaluations` (sans routes HTTP), matrice des permissions, contrats Zod partagés.
- Tests unitaires et suite d'intégration PostgreSQL (`npm run test:int -w @tesla/api`).
- Règles RM-001 à RM-012 et documentation associée.

### Ajouté — phase 0 (fondations), 2026-10-28
- Monorepo npm workspaces : `apps/web`, `apps/api`, `packages/shared`, `packages/config`.
- API NestJS 12 : préfixe `/api/v1`, validation de l'environnement, Swagger, format d'erreur homogène, journalisation des requêtes, CORS, `GET /api/v1/health`, modules réservés.
- Prisma 7 / PostgreSQL : modèles `User`, `Session`, `ScoutProfile`, `ProgressionStage`, `AuditLog`, migration initiale, seed des étapes de progression.
- Web Next.js 16 : identité visuelle de la Communauté Nikola Tesla, accueil, connexion (visuelle), espaces routier / chef / responsable, pages 404, erreur, chargement, hors ligne.
- PWA : manifest, icônes, service worker, structure IndexedDB.
- Outillage : ESLint, Prettier, Vitest, Docker Compose (PostgreSQL), GitHub Actions, workspace VS Code.
- Documentation : `CLAUDE.md`, `AGENTS.md`, `.claude/rules/`, `docs/`.
