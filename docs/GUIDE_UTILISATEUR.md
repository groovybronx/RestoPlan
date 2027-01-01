# Notice d'utilisation — RestoPlan

Bienvenue dans **RestoPlan**, votre outil de planification d'équipe conçu pour la restauration (Salle & Cuisine).
Toutes vos données sont stockées **localement dans votre navigateur** (IndexedDB) : aucun compte n'est requis et rien n'est envoyé sur un serveur externe.

---

## Sommaire

1. [Premier démarrage](#1-premier-démarrage)
2. [Découvrir l'interface](#2-découvrir-linterface)
3. [Gérer le planning](#3-gérer-le-planning)
4. [Planification automatique & outils rapides](#4-planification-automatique--outils-rapides)
5. [Modèles de semaine & Saisons](#5-modèles-de-semaine--saisons)
6. [Équipe & Vivier d'Extras](#6-équipe--vivier-dextras)
7. [Statistiques & Alertes HCR](#7-statistiques--alertes-hcr)
8. [Paramètres & règles HCR](#8-paramètres--règles-hcr)
9. [Sauvegardes, Import/Export & Impression](#9-sauvegardes-importexport--impression)
10. [Workflow hebdomadaire recommandé](#10-workflow-hebdomadaire-recommandé)

---

## 1. Premier démarrage

Lors de votre première ouverture, l'**Assistant de configuration** vous guide en 3 étapes :

1. **Établissement & règles** : nom du restaurant, mode de fonctionnement (_Coupure_, _Continu_ ou _Mixte_) et règles de vigilance HCR.
2. **Postes** : validation ou personnalisation des postes en Salle et en Cuisine (couleurs, statut _Responsable_).
3. **Équipe initiale** : ajout optionnel de vos premiers équipiers (vous pouvez aussi démarrer à vide).

À tout moment depuis cet assistant, vous pouvez :

- **Importer une sauvegarde JSON** existante pour retrouver vos données, ou
- **Charger les données de démonstration** pour explorer l'application immédiatement.

> Vous pouvez relancer cet assistant plus tard depuis le menu **`⋮`** de la barre supérieure → **Assistant de configuration**.

---

## 2. Découvrir l'interface

### Barre latérale gauche (Navigation)

| Icône                 | Onglet         | Rôle                                                                             |
| --------------------- | -------------- | -------------------------------------------------------------------------------- |
| Calendrier            | **Planning**   | Création, modification et publication des plannings (Jour / Semaine / Mois)      |
| Calendrier saisonnier | **Modèles**    | Studio de modèles de semaine et affectation au calendrier annuel                 |
| Équipe                | **Équipe**     | Gestion des salariés en contrat, des extras, des compétences et des absences     |
| Graphique             | **Stats**      | Suivi des heures planifiées, taux de couverture, écarts contrat et part d'extras |
| Engrenage             | **Paramètres** | Horaires d'ouverture, besoins par poste et règles HCR                            |
| Lune / Soleil         | **Thème**      | Bascule instantanée entre le mode clair et le mode sombre                        |

### Barre supérieure (Actions & Période)

- **À gauche** :
  - Flèches **`<` `>`** pour reculer/avancer d'un jour, d'une semaine ou d'un mois.
  - **Clic sur la date affichée** : revient immédiatement à aujourd'hui.
  - Badge **`Semaine XX`** et icône **cadenas** indiquant si la semaine est en _brouillon_ ou _publiée_.
- **Au centre** : sélecteur de période **`Jour` | `Semaine` | `Mois`**.
- **À droite** :
  - **`Annuler` / `Rétablir`** : annule ou rétablit jusqu'aux 20 dernières actions.
  - **Pastille de modèle actif** (en vue Semaine) : affiche le modèle de semaine appliqué et permet de le prévisualiser ou d'en changer.
  - **`Auto-planifier`** : génère automatiquement le planning de la semaine.
  - **Badge `Alertes`** : ouvre le panneau des alertes et conflits détectés.
  - **Menu `⋮` (Plus d'actions)** : _Combler avec les Extras_, _Copier semaine précédente_, _Sauvegardes & Import/Export_, _Exporter JSON_, _Imprimer le planning_, _Assistant de configuration_.
  - **Bouton principal `Publier le planning`** : verrouille la semaine (ou la repasse en brouillon si déjà publiée).

---

## 3. Gérer le planning

### A. Vue Semaine — par Employés

C'est la vue principale pour construire et ajuster votre planning :

![Planning hebdomadaire par employés](./screenshots/planning-week-employees.png)

- **Basculer `Employés` | `Postes`** : utilisez le sélecteur dans le coin supérieur gauche de la grille.
- **Ligne `Non assignés`** (en haut) : affiche chaque poste encore manquant pour chaque journée.
  - **Cliquez sur un poste vacant** pour ouvrir le sélecteur intelligent (les équipiers disponibles, qualifiés et en déficit d'heures contrat apparaissent en premier).
  - **Glissez-déposez un poste vacant** directement sur la ligne d'un équipier pour le lui attribuer.
- **Créer ou modifier un shift** :
  - Survolez une cellule vide et cliquez sur **`+`** (ou cliquez directement sur la cellule) pour créer un créneau.
  - Cliquez sur un shift existant pour modifier ses horaires, son poste, son statut, sa **pause repas** ou le supprimer.
  - Utilisez les **Modèles de shifts** intégrés à la fenêtre pour appliquer en un clic des horaires récurrents (ex. _Midi Salle_, _Soir Cuisine_) ou sauvegarder un créneau comme modèle.
- **Glisser-déposer (Drag & Drop)** :
  - **Déplacer** : faites glisser une carte de shift vers un autre jour ou un autre équipier.
  - **Copier** : maintenez **`Alt`** ou **`Ctrl`** en faisant glisser un shift pour le dupliquer.
  - Les cellules survolées se colorent en **vert** (autorisé) ou en **rouge** (bloqué : service fermé, absence, repos fixe, compétence manquante ou doublon).
- **Filtrer l'affichage par équipier (toggles)** :
  - Chaque ligne d'équipier dispose d'un **interrupteur (toggle)** à droite de son nom pour afficher ou masquer ses shifts.
  - Utilisez les raccourcis **`Aucun`** et **`Tout`** en haut à gauche (sous `Employés | Postes`) pour isoler rapidement l'emploi du temps d'un ou plusieurs équipiers.
  - Le compteur **`X/N affichés`**, les badges de pôle (`SALLE · 2/7`) et la ligne **`Heures travaillées`** en bas de grille se mettent à jour automatiquement sur les seuls équipiers affichés.
  - À l'impression, les équipiers masqués sont automatiquement exclus pour obtenir un planning ciblé.

![Filtrage des shifts par équipier avec les toggles](./screenshots/planning-week-filtered.png)

![Filtrage des shifts par équipier avec les toggles](./screenshots/planning-week-filtered.png)

- **Absences & Repos fixes** :
  - Les jours d'absence (_Congés payés_, _Maladie_, _Repos exceptionnel_) et les _Repos fixes_ apparaissent sous forme de blocs hachurés.
  - Si un shift travaillé chevauche une absence ou un repos fixe, un badge d'alerte **`!`** s'affiche sur la carte.
- **Épingler un créneau ou une semaine d'équipier (protection auto-planning)** :
  - Chaque carte de shift dispose au survol d'une petite **épingle (`Pin`)** dans le coin supérieur droit permettant de **figer ce créneau** : il ne sera pas modifié ni remplacé par l'**auto-planning**, la **copie de la semaine précédente** ou l'**application d'un modèle de semaine**, tout en restant **modifiable et déplaçable manuellement**.
  - Chaque ligne d'équipier dispose également d'un bouton **épingle** à côté de l'interrupteur de visibilité pour épingler/désépingler en un clic **tous ses créneaux de la semaine active**.
  - Une carte épinglée affiche un liseré ambre et l'épingle reste visible en permanence. Contrairement au cadenas de journée/semaine publiée, l'épingle laisse la main au manager pour les ajustements manuels.
- **Verrouiller une journée ou publier la semaine** :
  - Cliquez sur le petit **cadenas** dans l'en-tête d'un jour pour protéger uniquement cette journée contre toute modification (même manuelle).
  - Cliquez sur **`Publier le planning`** en haut à droite pour verrouiller toute la semaine. Pour remodifier, cliquez sur **`Publié · Brouillon`**.

### B. Vue Semaine — par Postes

Affiche le planning regroupé par poste (_Manager_, _Chef de rang_, _Barman_, _Chef_, etc.) afin de vérifier d'un coup d'œil la couverture de chaque service et de combler rapidement les créneaux manquants.

### C. Vue Jour

Frise horaire détaillée de **`08h` à `04h`** permettant de visualiser le chevauchement des équipes dans la journée, l'effectif présent heure par heure, et de cliquer pour ajouter/modifier un shift.

![Vue Jour — frise horaire](./screenshots/planning-day.png)

### D. Vue Mois

Calendrier mensuel indiquant pour chaque semaine son **modèle saisonnier** et pour chaque jour l'état de couverture par service (complet ou postes manquants). Cliquez sur n'importe quel jour pour ouvrir directement sa semaine.

![Vue Mois — calendrier de couverture](./screenshots/planning-month.png)

---

## 4. Planification automatique & outils rapides

Disponibles en vue **Semaine** (tant que la semaine est en brouillon) :

- **`Auto-planifier`** : remplit automatiquement la semaine en donnant la priorité aux **Contrats** (afin d'atteindre leurs heures hebdomadaires), puis aux **Extras**, tout en respectant les compétences, les plafonds journaliers/hebdomadaires, les absences, les repos fixes et vos règles HCR.
  - Les **créneaux épinglés** sont intégralement conservés (ils comptent comme acquis pour la couverture, les heures contrat et les repos HCR).
  - Si un équipier a activé **« Auto-appliquer lors de l'auto-planning »** sur son **planning fixe**, ses créneaux fixes compatibles sont automatiquement injectés et épinglés (les éventuels conflits d'absence ou de service fermé sont ignorés et résumés dans la notification).
  - Une sauvegarde automatique est créée juste avant le calcul.
- **`Combler avec les Extras`** (menu `⋮`) : conserve tous les shifts déjà posés (y compris épinglés) et ne complète que les postes encore vacants avec votre vivier d'extras disponibles.
- **`Copier semaine précédente`** (menu `⋮`) : duplique les shifts de la semaine précédente sur la semaine active sans écraser les créneaux déjà épinglés sur la semaine cible.

---

## 5. Modèles de semaine & Saisons

L'onglet **Modèles** permet d'adapter vos besoins et horaires selon la saisonnalité (ex. _Semaine type_, _Haute saison été_, _Fêtes de fin d'année_, _Basse saison_) :

- Créez, dupliquez ou enregistrez un modèle à partir de la semaine en cours.
- Définissez les jours/services ouverts, les effectifs requis par poste et les créneaux types.
- **Dépôt multi-colonnes dans l'Atelier de modèles** : pour éviter de glisser un même poste jour par jour, cliquez sur les **en-têtes de jours** (`Lun` à `Dim`) ou utilisez les raccourcis **`Lun–Ven`**, **`Sam–Dim`** ou **`Tous`** au-dessus de la grille (bouton **`Effacer`** pour réinitialiser). Lors du glisser-déposer d'un poste ou d'un modèle de créneau depuis la palette :
  - toutes les cellules ciblées sur le service survolé s'illuminent en bleu et le curseur affiche un badge **`×N`** ;
  - la case directement survolée est toujours ajoutée (et ouverte si elle était fermée) ;
  - les autres colonnes sélectionnées ne reçoivent le créneau que si le service y est **déjà ouvert**, afin d'éviter de rouvrir par erreur un jour de fermeture.
  - Le déplacement d'un créneau déjà posé sur la grille reste un déplacement simple (une seule case).
- Affectez vos modèles aux semaines de l'année via le **calendrier annuel** : les semaines concernées hériteront automatiquement des bons besoins.
- Depuis la barre supérieure du planning, cliquez sur la **pastille du modèle actif** pour prévisualiser ou appliquer un modèle sur la semaine en cours.

![Onglet Modèles & Saisons](./screenshots/templates.png)

---

## 6. Équipe & Vivier d'Extras

L'onglet **Équipe** centralise tous vos collaborateurs :

![Onglet Équipe & Vivier d'Extras — vue Tableau](./screenshots/team-table.png)

- **Vue Tableau (par défaut) & Vue Cartes** : basculez entre une lecture tabulaire compacte et des fiches détaillées.
- **Filtres et tri** : filtrez par statut (_Tous_, _Contrats_, _Extras_), par pôle (_Salle_, _Cuisine_, _Responsables_), par poste ou par recherche nominative, et triez par nom, poste, secteur, heures ou écart contrat.
- **Colonne `Planifié / Contrat`** : compare les heures planifiées sur la période active (**Jour**, **Semaine** ou **Mois**) à la base contrat proratisée sur cette même période, avec l'écart coloré (`+` en ambre, `-` en bleu, `0h` en vert).
- **Fiche équipier** (clic sur un nom dans le Planning ou dans Équipe) :
  1. **Planning (Vue d'ensemble)** : résumé des heures, mini-planning de la période (modes _Tableau_ et _Agenda_), alertes propres à l'équipier, bouton de **copie texte** (pratique pour envoyer par SMS/WhatsApp) et impression.
     - **Bloc dépliable « Planning fixe & repos »** (situé juste sous le mini-planning) :
       - **Tout est centralisé dans la grille hebdomadaire** (`Lundi–Dimanche × Midi/Soir`) :
         - Cliquez sur une case pour cycler : **`Vide` → `Travaillé` → `Repos` → `Vide`**.
         - Cliquez sur l'**en-tête d'un jour** (`Lun`, `Mar`, `Mer`…) pour basculer la **journée entière** en `Repos` (ou la vider) en un seul clic.
       - Ajustez directement le **poste** (uniquement parmi les postes maîtrisés de l'équipier définis dans _Profil & Postes_) et les **horaires** d'un créneau travaillé sélectionné (clic droit ou sélection) ; les couleurs des créneaux suivent automatiquement celles du planning principal, et une alerte signale un poste supprimé.
       - Cliquez sur **`Capturer semaine`** pour reprendre en un clic les créneaux `Travaillé` / `Repos` déjà planifiés pour cet équipier sur la semaine active (les `CP` / `AM` sont ignorés).
       - Activez l'interrupteur **« Auto-appliquer lors de l'auto-planning »** pour que son planning fixe soit injecté et épinglé automatiquement à chaque auto-planification.
       - Cliquez sur **`Appliquer à la semaine`** (avec l'option **« Épingler à l'application »** cochée par défaut) pour projeter le planning fixe sur la semaine active. Les `CP` / `AM` existants ne sont jamais écrasés ; si des créneaux existants doivent être remplacés ou si des conflits (absence, service fermé) sont détectés, une confirmation vous est demandée avant application. Action annulable (`Undo`).
  2. **Profil & Postes** : statut (_Contrat_ / _Extra_), heures contrat hebdomadaires, plafonds max jour/semaine et **polyvalence ordonnée** (`#1` poste principal, `#2`, `#3`...). (Les jours de repos fixes sont désormais centralisés dans le bloc **Planning fixe & repos** de l'onglet _Planning_.)
  3. **Absences & Congés** : déclaration et suivi des congés payés, arrêts maladie et repos exceptionnels sur une plage de dates.

---

## 7. Statistiques & Alertes HCR

### Onglet Stats

Donne une vision consolidée sur la période choisie (**Jour**, **Semaine** ou **Mois**) :

- Total des heures planifiées vs heures nécessaires et **taux de couverture**.
- Répartition **Contrats vs Extras**.
- Détail par poste et tableau récapitulatif par équipier (heures planifiées, base contrat sur la période, écart, jours de repos, nombre d'alertes).

![Onglet Statistiques](./screenshots/stats.png)

### Panneau Alertes

Accessible à tout moment via le badge **`Alertes`** en haut à droite, il classe les anomalies en deux niveaux :

- **Erreur (rouge)** : conflit avec une absence ou un repos fixe, dépassement de plafond horaire, non-respect du repos quotidien ou de l'amplitude journalière.
- **Avertissement (ambre)** : poste sous-doté, dépassement d'heures contrat, repos hebdomadaire ou jours consécutifs insuffisants.

---

## 8. Paramètres & règles HCR

L'onglet **Paramètres** enregistre automatiquement chaque modification :

- **Établissement** : nom du restaurant et mode d'exploitation (_Coupure_ Midi/Soir, _Continu_, ou _Mixte_).
- **Règles de vigilance HCR** :
  - Repos quotidien minimal entre un service du soir et le lendemain midi (ex. `11h`).
  - Amplitude journalière maximale (ex. `13h`, pauses comprises).
  - Déduction automatique de la pause repas (ex. `30 min` par shift, ajustable au cas par cas sur chaque shift).
  - Nombre minimal de jours de repos hebdomadaire et exigence éventuelle de jours consécutifs.
- **Postes** : nom, couleur, pôle (_Salle_ / _Cuisine_) et case _Responsable_.
- **Ouvertures & besoins** : configuration par jour et par service (ouvert/fermé, horaires par défaut et effectif requis par poste).

![Onglet Paramètres & règles HCR](./screenshots/settings.png)

---

## 9. Sauvegardes, Import/Export & Impression

Accessible depuis le menu **`⋮`** de la barre supérieure :

- **Sauvegardes automatiques (Instantanés)** : RestoPlan conserve automatiquement jusqu'à **15 sauvegardes** avant chaque opération sensible (auto-planification, import, restauration). Vous pouvez aussi créer une sauvegarde manuelle ou restaurer un instantané en un clic.
- **Exporter JSON** : télécharge l'intégralité de votre base (paramètres, postes, équipiers, plannings, absences, modèles) dans un fichier `.json` à archiver ou transférer sur un autre ordinateur.
- **Importer JSON** :
  - Mode **Fusionner** : ajoute ou met à jour les éléments sans écraser le reste.
  - Mode **Remplacer** : remplace l'ensemble des données (une sauvegarde de sécurité est automatiquement créée avant).
- **Imprimer le planning** : formate automatiquement les grilles en thème clair sans les barres de navigation ni les boutons d'action.

---

## 10. Workflow hebdomadaire recommandé

1. **Vérifier les absences** dans l'onglet **Équipe** (ou via la fiche d'un équipier).
2. **Sélectionner la semaine** dans **Planning** et vérifier le **modèle saisonnier** actif.
3. **Lancer `Auto-planifier`** (ou `Copier semaine précédente`), puis ajuster finement par glisser-déposer ou clic sur les postes vacants.
4. **Contrôler le panneau `Alertes`** et les écarts d'heures dans la colonne **Total** (ou l'onglet **Stats**).
5. **Cliquer sur `Publier le planning`** pour verrouiller la semaine, puis imprimer ou partager le planning individuel de chaque équipier.
