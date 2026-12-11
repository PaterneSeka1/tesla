# Travaux attribués et fiches médicales consultées par le plein (D224, D225)

Chantier du 2026-12-11, branche `feat/parcours-attributions-medical`. Cahier des charges :
[prompts/TESLA_FICHES_MEDICALES_ET_LECONS_A_ATTRIBUER.md](../prompts/TESLA_FICHES_MEDICALES_ET_LECONS_A_ATTRIBUER.md).

## 1. Travaux attribués (D224)

### Principe
Le responsable plein en fonction attribue à un routier une **leçon d'un module publié** et un
**questionnaire publié**, avec une **échéance de remise** et une consigne facultative. Le travail
apparaît aussitôt dans « Mes leçons à travailler » (`/mes-travaux`) et sur l'accueil du routier.

| Règle | Mise en œuvre |
| --- | --- |
| Réservé au plein en fonction | `assignment.manage` (`OFFICIEL`), revérifié dans la transaction (`assertCanAtWrite`) ; adjoint, assistants, administrateur et ancien plein refusés |
| Routiers seulement | fiche `kind = ROUTIER` active ; jamais un apprenant adulte (D185) |
| Questionnaire du module ou général | un questionnaire rattaché à un autre module est refusé (`ASSIGNMENT_EVALUATION_SCOPE`) |
| Éligibilité inchangée | l'attribution **ne débloque rien** : le routier doit déjà être éligible (étape, dérogation, verrou de rattrapage D177) ; sinon `ASSIGNMENT_NOT_ELIGIBLE` |
| Aucune tentative à l'attribution | la tentative naît quand le routier commence (en ligne, hors ligne, ou papier saisi par l'encadrement) et se rattache au travail (événement `DEMARREE`) |
| Version retenue | la version publiée au moment de l'attribution ; une copie commencée la conserve même si une nouvelle version est publiée |
| Un travail ouvert par routier et questionnaire | index unique partiel `learning_assignments_one_open_per_scout` |
| Échéance | instant exclusif apprécié **à la réception par le serveur** (`receivedAt < dueAt`) ; une date sans heure vaut « jusqu'à la fin de la journée, heure d'Abidjan » (lendemain 00:00 UTC) ; l'horloge de l'appareil n'est jamais utilisée |
| Après l'échéance | la leçon reste lisible ; aucun démarrage ; un envoi tardif (en ligne ou hors ligne) est **conservé** sur le serveur sans être remis (`REMISE_HORS_DELAI`) ; aucun zéro, acquis, résultat ni changement d'étape automatique |
| Prolongation | le plein modifie l'échéance (révision attendue, motif facultatif, 409 `ASSIGNMENT_CHANGED` sinon) ; l'autorisation hors ligne est prolongée d'autant ; le routier remet alors sa copie conservée (« Remettre ma copie ») |
| Annulation | motif obligatoire ; rien n'est supprimé ; la copie commencée reste |
| Papier | la date déclarée de réalisation saisie par l'encadrement est comparée à l'échéance ; un routier sans compte n'est jamais notifié |
| Traçabilité | table d'événements en ajout seul (trigger), audit `assignment.*`, travaux jamais supprimés (trigger) |

### Notifications (D224)
`TRAVAIL_ATTRIBUE`, `TRAVAIL_ECHEANCE_MODIFIEE`, `TRAVAIL_ANNULE`, `TRAVAIL_RAPPEL` (traitement
quotidien, échéance dans les 48 h, une seule fois par échéance). Clés de déduplication
`assignment:<id>:…`. Aucune notification après remise ou annulation, ni pour un routier sans compte.

### API
| Route | Permission |
| --- | --- |
| `GET /assignments?scoutProfileId&status=open\|all`, `GET /assignments/:id` | `assignment.manage` |
| `POST /assignments`, `POST /assignments/:id/due`, `POST /assignments/:id/cancel` | `assignment.manage` |
| `GET /me/assignments`, `POST /me/assignments/:id/submit` | `assignment.own` |

Contrats : `packages/shared/src/learning/assignments.ts`. Migration additive
`20261211090000_learning_assignments` (**non appliquée** à une base réelle).

### Écrans
- Fiche routier → section « Leçons attribuées » (plein) : attribuer, modifier l'échéance, annuler, historique.
- `/mes-travaux` (routier) : leçon, module, questionnaire, échéance, consigne, état, « Étudier », « Passer l'évaluation », « Remettre ma copie ».
- Accueil : un travail dont l'échéance tombe dans les 48 h passe en tête ; lien « n leçons à travailler ».

## 2. Fiches médicales consultées par le plein (D225)

| Règle | Mise en œuvre |
| --- | --- |
| Lecteur unique | `medicalRecord.readAny` (`OFFICIEL`), revérifié dans la transaction ; aucun accès pour l'adjoint, les assistants ni l'administrateur ; un ancien plein perd l'accès immédiatement |
| Population | routiers actifs (`kind = ROUTIER`, avec ou sans compte) et membres actifs de l'encadrement ; le plein ne se voit pas lui-même dans la liste (sa fiche reste sur « Mon profil ») |
| Annuaire | nom, matricule, équipe ou fonction, état (`Fiche renseignée`, `Fiche non renseignée`, `Sans compte — aucune fiche médicale enregistrée`), date de mise à jour ; jamais un détail de santé |
| Détail | lecture seule, déchiffré par l'API ; chaque consultation est journalisée sans contenu (`medical.viewed`) |
| Hors ligne | `/medical-records/` exclu du dépôt local ; `gcTime: 0` ; réponses `Cache-Control: no-store` |
| Titulaire informé | texte de la fiche : « Visible par vous et, en lecture seule, par le responsable plein en fonction (chaque consultation est enregistrée). » |

API : `GET /medical-records/holders?search&filter=TOUS|ROUTIERS|CHEFS`, `GET /medical-records/holders/:userId`.
Écran : `/administration/fiches-medicales` (menu Routiers, plein seul).

## 3. Points à valider par le responsable
1. Fenêtre de rappel de 48 h (`ASSIGNMENT_REMINDER_HOURS`, valeur technique).
2. Démarrage refusé après l'échéance (plutôt qu'une passation « hors délai » ouverte).
3. Une attribution ne débloque pas un routier non éligible (pas de dérogation implicite).
4. Seuls les questionnaires du module choisi ou généraux sont attribuables avec une leçon.
5. Leçon retirée d'une nouvelle version : le routier est invité à s'adresser au responsable (pas de lecture de la version archivée par ce lien).
6. Un routier sans compte figure dans l'annuaire médical sans fiche : la fiche médicale reste liée au compte (D135).

## 4. Tests
- Unitaires : `apps/api/src/modules/assignments/assignments.spec.ts` (bornes d'échéance, conversion civile, états, tri, version, permissions).
- Intégration : `apps/api/test/assignments.int-spec.ts` (8 cas, dont hors ligne tardif), `apps/api/test/medical-directory.int-spec.ts` (4 cas).
- Web : `navigation.test.ts` (accès `/mes-travaux`, `/administration/fiches-medicales`), `offline-first.test.ts` (exclusion), `home.test.ts` (priorité de l'accueil).
