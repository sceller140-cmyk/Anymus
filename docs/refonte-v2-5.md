# Anymus — refonte premium V2.5 (16/12/2026)

La V2.5 se place entre la V2 (objectifs et habitudes) et la suite. Elle rend Anymus plus calme,
plus beau et plus rapide à utiliser, sans perdre aucune donnée. Sources : la revue « premium »,
le prototype et le document des 11 prompts (Claude Docs).

## Direction artistique

**Règle des fonds.** Pas de néons brillants dans les fonds. Les fonds restent noirs ou en surfaces
translucides très discrètes : pas de lueur colorée, pas de halo, pas de dégradé lumineux derrière les
contenus. L'or sert aux éléments (texte, traits, anneaux, cases), jamais à éclairer un fond.

Toutes les valeurs sont dans `src/styles/variables.css` (chargé avant `src/App.css`).

| Élément | Valeur |
| --- | --- |
| Fond | `#0A0A0C` |
| Surfaces | blanc à 3,5 %, 6 %, 9 % (jamais de gris opaque) ; calques opaques `#18181A` |
| Traits | blanc à 7 %, 1 px seulement |
| Texte | `#EEEAE2`, doux `#9B978F`, pâle `#5F5C57` |
| Or | `#D6B46E`, clair `#ECD59F`, foncé `#B8913F` ; un élément plein (bouton principal, case cochée) prend un dégradé diagonal clair → foncé |
| Urgent | `#D98A7E`, en petit point ou en texte, jamais en aplat |
| Rayons | 10 / 16 / 22 px |
| Espacements | grille de 4 et 8 px ; marges de page 40 px ; 28 à 32 px entre blocs |
| Durées | 120 ms (survol), 220 ms (clic), 380 à 500 ms (changement de vue) |
| Courbes | `cubic-bezier(.22,1,.36,1)` ; rebond `cubic-bezier(.34,1.56,.64,1)` réservé aux réussites |
| Mouvement réduit | si Windows demande moins d'animations, elles sont coupées |

**Accents.** Quatre au lieu de six : Or, Platine, Jade, Indigo (chacun en normal, clair, foncé).
Les anciens réglages sont convertis automatiquement (migration 3 de la base, et à l'import d'un
ancien export) : rouge → or, violet / bleu / cyan → indigo, vert → jade.

**Typographie.** Interface en Segoe UI Variable (12,5 à 15 px), chiffres tabulaires pour les heures,
dates et compteurs. Titres et grands chiffres en Instrument Serif (droit et italique), fournie avec
l'application dans `src/assets/polices/` sous licence OFL (`OFL.txt`) : aucune police chargée depuis
Internet. L'italique or met en valeur le prénom ou un mot clé. Petits libellés en capitales,
espacement 0,08 em, 10,5 px, texte pâle.

**Logo « Orbite ».** Un anneau or presque fermé, avec un point au bout. Source :
`src-tauri/icons/source/anymus-icone.svg` ; les icônes Windows sont générées par `npx tauri icon`
(fichiers `src-tauri/icons/*.png`, `icon.ico`, `icon.icns`). Dans la barre latérale, l'anneau seul
(`src/composants/LogoOrbite.tsx`) suivi de « Anymus » en Instrument Serif. Le logo reste or quel que
soit l'accent choisi.

## Les 11 étapes

| N° | Étape | État |
| --- | --- | --- |
| 1 | Design et logo | fait |
| 2 | Alléger l'accueil et les Réglages : citation, carte objectif à long terme (valeur gardée), carte résumé, choix de langue retirés. Focus, Budget et Statistiques restent dans la barre latérale (choix de Clive, 16/12) | fait |
| 3 | Rail Jour / Semaine / Cap (touches 1, 2, 3) et transitions de zoom ; Focus, Budget et Statistiques gardés sous un trait ; Semaine = Tâches + Agenda, Cap = Objectifs + Habitudes en onglets (provisoire) | fait |
| 4 | Magasin de données partagé, mises à jour immédiates, silhouettes de chargement, « Annuler » 5 s au lieu des confirmations de suppression | fait |
| 5 | Vue Jour : intention, anneau du jour, les trois (vraies tâches), rituels, fil horaire, Ensuite et Demain ; rituel du matin et clôture du soir ; « habitudes » devient « rituels » dans l'interface ; migration 4 | fait |
| 6 | Capture rapide Ctrl K : noter (tâche ou rdv), chercher, aller ; lecture du français testée (26 tests) ; « Ajoutée à vendredi · Annuler » | fait |
| 7 | Caps et jalons : migration 5, formulaires Cap ou Jalon, cap servi par un rituel, conseil au-delà de trois caps, jalon dépassé signalé | fait |
| 8 | Vues Semaine et Cap : sept colonnes, bac « À planifier », glisser-déposer, Alt + flèches, bouton Mois ; cartes des caps, bloc Rituels, détail d'un cap ; migration 6 (plus de statut « en cours ») ; anciennes pages retirées | fait |
| 9 | Focus en calque (ex-V3) : calque noir avec anneau or, 25/5, 50/10 ou personnalisé, pause, interruptions déclarées (touche I), pastille réduite (Échap), écran de fin ; lancement au survol d'une tâche, par Ctrl K et par le rail ; temps de focus sur la tâche, le Jour et le cap ; migration 7 | fait |
| 10 | Bilan et revue de la semaine (remplace la V5) : vue Bilan (touche 4) à la place de Statistiques dans le rail, quatre chiffres et leur écart, focus par jour, observations et suggestions, revue en trois écrans, « les trois de la semaine » en tête de la Semaine ; migration 8 | fait |
| 11 | Finitions Windows et premier lancement : Mica sombre, barre de titre intégrée, icône dans la zone de notification, raccourci global Ctrl + Maj + Espace, démarrage avec Windows (coupé par défaut), notifications, premier lancement guidé sur base neuve, CSP stricte, installateur NSIS ; pas de migration | fait |

Chaque étape : un commit, `npm run build` et `cargo test` passent, les données V1/V2 et
l'export/import restent valides. Toute modification de la base passe par le prochain numéro libre de
migration, avec sauvegarde datée avant.

## Navigation (étape 3)

- Rail de 72 px (`src/composants/Rail.tsx`) : anneau Orbite, échelle Jour → Semaine → Cap (une
  pastille par vue, reliées par un trait de 1 px ; la pastille or glisse en 380 ms vers la vue
  active), puis Focus, Budget et Statistiques sous un trait (pages « bientôt », choix de Clive),
  et en bas le rond des Réglages avec l'initiale du prénom.
- Vues et anciennes pages : `src/navigation.ts`. Onglets provisoires : `src/composants/Onglets.tsx`.
- Touches 1, 2, 3 hors champ de saisie et hors fenêtre ouverte ; Échap ferme les fenêtres.
- Transitions de zoom : `src/lib/transition.ts` (View Transitions, 420 ms). Si Windows a coupé les
  « effets d'animation » (Paramètres > Accessibilité > Effets visuels), toutes les animations
  d'Anymus sont coupées aussi : c'est voulu.

## Données partagées et Annuler (étape 4)

- Magasin unique `src/magasin.tsx` (React `useState` + contexte, sans nouvelle dépendance : Zustand
  n'apportait rien ici). Il charge une seule fois tâches, événements, objectifs, habitudes du jour et
  priorités du jour ; les pages le lisent, il n'y a plus de « Chargement… » en changeant de vue.
- Le jour local est vérifié toutes les 30 s : à minuit, habitudes et priorités sont rechargées.
- Mises à jour immédiates (déplacer une tâche, cocher une habitude, une priorité ou une étape) :
  l'écran change d'abord, la partie Rust confirme ensuite ; en cas d'échec l'écran revient en
  arrière et un message s'affiche. Progressions et séries sont relues après coup (calculées en Rust).
- Suppressions (tâche, événement, objectif, étape, habitude) : l'élément disparaît, une barre
  « … supprimée · Annuler » reste 5 s (pause au survol ou au clavier) ; la base n'est modifiée qu'à
  la fin. Fermer l'app pendant ces 5 s conserve l'élément. `src/composants/BarresAnnuler.tsx`.
- Confirmations gardées : import qui remplace les données, effacement des exemples. Un import
  abandonne les suppressions encore en attente.
- Premier chargement : silhouettes (`src/composants/Silhouettes.tsx`).

## Vue Jour (étape 5)

- Migration 4 (`src-tauri/src/db.rs`) : sur `taches`, colonnes facultatives `jour_planifie`,
  `heure_debut`, `heure_fin`, `duree_estimee_min`, `rang_du_jour` (1 à 3) ; nouvelle table `journees`
  (date, intention, matin_fait_le, soir_fait_le).
- Les priorités en texte libre d'aujourd'hui et des jours futurs deviennent de vraies tâches (jour
  prévu = leur date, place = leur rang, terminées si cochées), puis sont retirées de `priorites_jour`
  pour ne jamais être converties deux fois. Les priorités passées restent dans la table (historique,
  plus affichées). Même conversion à l'import d'une ancienne sauvegarde JSON.
- Une seule tâche par place parmi « les trois » d'un jour : l'ancienne la cède. Changer le jour prévu
  d'une tâche retire son créneau et sa place.
- Vue Jour (`src/pages/Accueil.tsx`) : en-tête (date, salutation, intention cliquable, anneau des tâches
  prévues aujourd'hui), les trois et les autres tâches du jour, rituels du jour, fil horaire 7 h – 22 h
  (élargi si besoin) avec la ligne « maintenant », cartes Ensuite et Demain.
- Rituel du matin et clôture du soir : `src/composants/RituelsJournee.tsx`. Le matin s'ouvre à la
  première ouverture de la journée ; « Plus tard » le ferme jusqu'au lendemain. « Clôturer la journée »
  apparaît à partir de 18 h : reporter à demain, plus tard cette semaine (après-demain), sans date, ou
  laisser.
- Le formulaire de tâche permet de choisir le jour prévu, le créneau et la durée estimée.
- Pas encore de bouton Focus (étape 9).

## Capture rapide Ctrl K (étape 6)

- Ctrl K, ou la loupe en bas du rail, ouvre la barre (`src/composants/Capture.tsx`). La vue derrière se
  floute et s'assombrit (voile neutre `--voile-leger`, sans lueur). Échap ferme et rend le curseur.
- Entrée crée une tâche ; un texte qui commence par « rdv », « rendez-vous » ou « événement » crée un
  événement (aujourd'hui si aucune date). Après la création : « Ajoutée à vendredi · Annuler » pendant
  5 secondes ; Annuler supprime ce qui vient d'être créé.
- Chercher : tous les mots tapés doivent se trouver dans le titre, la description (ou la catégorie)
  d'une tâche, d'un événement, d'un objectif ou d'un rituel. ↑ ↓ puis Entrée ouvrent la tâche ou
  l'événement dans son formulaire ; un objectif ou un rituel ouvre l'onglet correspondant de Cap.
- Aller : « jour », « semaine », « cap », « réglages ».
- Lecture du français : `src/lib/capture.ts`, sans dépendance ni service en ligne. Écrite en TypeScript
  parce qu'elle tourne à chaque frappe pour afficher les étiquettes (pas d'aller-retour vers Rust),
  testée avec le lanceur de tests intégré à Node (`npm test`, `src/lib/capture.test.ts`), sans outil
  ajouté. Règles retenues :
  - un jour de la semaine désigne le prochain de ce nom, aujourd'hui compris ; « lundi prochain » celui
    de la semaine suivante ;
  - « le 19 » (avec « le ») : ce mois-ci s'il n'est pas passé, sinon le mois suivant ; un quantième qui
    n'existe pas dans un mois (31) passe au prochain mois qui l'a. Un nombre seul (« Chapitre 3 ») reste
    dans le titre ;
  - une heure sans date : aujourd'hui si elle n'est pas passée, sinon demain ;
  - « 1h30 » ou « 2h » sans « à » devant et sous 5 h sont des durées ; « à 2h », « 14h » sont des heures ;
  - #mot relie l'objectif dont le titre contient ce mot (sans tenir compte des accents), sinon le mot
    devient la catégorie ;
  - avec une heure et une durée, l'heure de fin est calculée.

## Caps et jalons (étape 7)

- Migration 5 (`src-tauri/src/db.rs`) : colonne `type` ('cap' ou 'jalon') sur `objectifs` (la colonne
  `niveau` reste comme historique), colonne `cap_id` facultative sur `habitudes`.
- Conversion (`SQL_CONVERSION_OBJECTIFS`) : tout objectif sans parent devient un cap ; tout objectif qui a
  un parent devient un jalon, rattaché à son ancêtre le plus haut. Étapes et tâches liées restent sur leur
  objectif. Même conversion à l'import d'une sauvegarde plus ancienne.
- L'ancien « objectif à long terme » en texte libre devient un cap s'il a été écrit par l'utilisateur
  (pas le texte d'exemple du premier lancement) et qu'aucun cap ne porte ce titre. Le paramètre reste
  dans la base, sans être utilisé. Pour Clive, qui a choisi de garder la phrase d'exemple comme premier
  cap (24/12/2026), elle a été marquée comme la sienne juste avant la migration de sa base.
- Règles (`src-tauri/src/objectifs.rs`) : un cap n'a pas de parent ; un jalon appartient à un cap et a une
  date cible ; un cap qui a des jalons ne peut pas devenir un jalon ; supprimer un cap transforme ses
  jalons en caps. Un rituel ne peut servir qu'un cap.
- Progression d'un cap : étapes cochées, tâches liées terminées et jalons atteints (1 ou 0, les abandonnés
  ne comptent pas), à parts égales ; l'ajustement manuel est conservé.
- Interface (onglet Objectifs, en attendant la vue Cap de l'étape 8) : formulaire Cap ou Jalon, filtre
  Tous / Caps / Jalons, bouton « Nouveau jalon » sur chaque cap, jalon dépassé signalé par un petit point,
  conseil discret au-delà de trois caps en cours (aucune limite technique). Le formulaire de rituel propose
  le cap servi. Dans Ctrl K, #mot vise un cap ou un jalon.

## Vues Semaine et Cap (étape 8)

- **Migration 6** : les tâches « en cours » repassent « à faire » (la contrainte de la table accepte
  toujours « en_cours » pour lire les anciennes sauvegardes ; l'import fait la même conversion).
- **Semaine** (`src/pages/Semaine.tsx`) : lundi à dimanche, flèches et « Aujourd'hui » ; jauge de
  charge par jour (durées estimées des tâches à faire + durées des événements, sur 8 h, rouge doux
  au-delà) ; bac « À planifier » (tâches à faire sans jour, filtres cap ou jalon, priorité, catégorie ;
  terminées sans jour repliées). Glisser-déposer avec les pointer events, sans bibliothèque ; déposer
  dans le bac retire le jour ; « Déplacée à … · Annuler ». Alt + ← / → déplace la tâche choisie d'un
  jour. Clic dans le vide d'une colonne : Ctrl K avec ce jour. Bouton « Mois » : grille mensuelle
  (`src/composants/GrilleMois.tsx`). La colonne d'aujourd'hui porte le view-transition-name
  « aujourdhui », comme l'en-tête de la vue Jour.
- **Cap** (`src/pages/Cap.tsx`) : une carte par cap en cours (anneau, frise des jalons, trois
  prochaines tâches, rituels liés avec quatre semaines de régularité) ; bloc « Rituels »
  (`src/composants/TableauRituels.tsx`, l'ancienne page Habitudes) pour les rituels sans cap ; caps en
  pause, atteints ou abandonnés repliés ; détail d'un cap (`src/composants/CarteObjectif.tsx` :
  modification, étapes, jalons, tâches liées, rituels du cap).

### Où sont passées les fonctions des anciennes pages

| Ancienne page | Fonction | Maintenant |
| --- | --- | --- |
| Tâches | Créer, modifier une tâche | Semaine (bouton « Nouvelle tâche », clic sur une tâche), Jour, Ctrl K |
| Tâches | Supprimer (avec Annuler) | Bouton « Supprimer » du formulaire de tâche (Semaine, Jour, Ctrl K) |
| Tâches | Cocher, décocher | Case ronde dans Semaine, Jour et les cartes de Cap |
| Tâches | Colonnes À faire / En cours / Terminé | Remplacées par les jours de la Semaine ; « en cours » retiré (migration 6) |
| Tâches | Recherche (titre, description, catégorie) | Ctrl K |
| Tâches | Filtres priorité, catégorie | Bac « À planifier » (plus le filtre par cap ou jalon) |
| Tâches | Filtre « en retard » | Échéance en rouge doux « en retard » dans le bac |
| Tâches | Tri manuel / échéance / priorité | Bac trié par échéance ; colonnes par heure puis place |
| Agenda | Vue du mois | Bouton « Mois » de la Semaine |
| Agenda | Vue d'un jour | Colonne du jour dans la Semaine, fil du jour dans Jour |
| Agenda | Créer, modifier, supprimer un événement | Semaine (« Nouvel événement », clic sur un événement), Ctrl K (« rdv … ») |
| Objectifs | Caps, jalons, étapes, tâches liées, progression | Cartes et détail d'un cap dans Cap |
| Objectifs | Filtre Tous / Caps / Jalons, « afficher les terminés » | Caps en cours en cartes, les autres repliés en bas ; tous les jalons dans le détail |
| Habitudes | Tableau de la semaine, cocher un jour passé, séries, taux, calendrier, historique | Bloc « Rituels » de Cap, et « Rituels de ce cap » dans le détail |

Rien n'a disparu, sauf le tri manuel par glisser dans une colonne du Kanban (la place parmi « les
trois » se choisit dans la vue Jour) et le statut « en cours », retiré à la demande du prompt.

## Étape 9 : Focus en calque (fait)

- **Données** : migration 7, table `sessions_focus` (début, fin prévue, fin, durées prévue et réelle,
  temps de pause, pause en cours, interruptions, note, résultat « terminee » ou « arretee »). Une seule
  session en cours à la fois. Supprimer une tâche garde ses sessions (le lien passe à vide).
  Export et import : les sessions sont dans la sauvegarde ; une ancienne sauvegarde sans sessions
  s'importe toujours.
- **Calcul du temps** (`src-tauri/src/focus.rs`, le même dans `src/lib/focus.ts`) : temps effectif =
  maintenant (ou la fin) − début − pauses terminées − pause en cours. Rien n'est compté chaque
  seconde : réduire l'app, mettre le PC en veille ou la fermer ne fausse pas la durée, et une
  session en cours reprend au redémarrage (en pastille). Testé par `cargo test`
  (`duree_juste_avec_pauses_et_redemarrage`) et `npm test`.
- **Calque** (`src/composants/CalqueFocus.tsx`, état dans `src/focus.tsx`) : fond noir uni, titre de la
  tâche en Instrument Serif, grand anneau or qui se vide, chiffres tabulaires. Pause / Reprendre
  (Espace), Interruption (touche I, avec une note d'une ligne facultative), Terminer, Arrêter.
  Échap réduit en pastille dans le coin (temps restant), un clic rouvre. À la fin : son doux, écran
  « 25 min sur … » avec « Tâche terminée », « Pause 5 min » (minuteur de pause) et « Encore une
  session ».
- **Lancement** : bouton « Focus » au survol d'une tâche (Jour, Semaine, cartes de Cap ; surbrillance
  discrète seulement), Ctrl K « focus 25 », « focus 50 », « focus Rendre le TP », entrée Focus du rail.
  La ligne de la tâche s'agrandit en calque (View Transitions), sauf si Windows a les animations
  coupées.
- **Temps affiché** : sur la tâche (Jour, Semaine), dans l'en-tête du Jour (« 1 h 15 de focus
  aujourd'hui ») et sur la carte du cap (jalons compris).
- **Honnêteté** : aucune mesure automatique des réseaux sociaux ni blocage d'applications ; les
  interruptions sont déclarées à la main. La notification Windows de fin arrive à l'étape 11.

## Étape 10 : Bilan et revue de la semaine (fait)

**Données (migration 8, sauvegarde datée avant).** `taches.nb_reports` (entier, 0 par défaut) augmente
de 1 chaque fois que le jour prévu d'une tâche non terminée est repoussé à un jour plus tard (avancer
la tâche ou retirer son jour ne compte pas). `objectifs.atteint_le` : quand un jalon passe à
« atteint » (les jalons déjà atteints reçoivent leur date de dernière modification). Nouvelle table
`revues_semaine` (`lundi` clé, `faite_le`, `choix` du type `t:12,j:3`). L'export et l'import les
contiennent ; les anciennes sauvegardes restent lisibles (valeurs par défaut).

**Calculs** (`src-tauri/src/bilan.rs`, tout en local, testés) :

| Chiffre | Règle |
|---|---|
| Tâches terminées | tâches terminées dont la date de fin (heure de Douala) tombe dans la semaine |
| Heures de focus | minutes des sessions de Focus terminées, comptées le jour (Douala) où elles ont commencé |
| Régularité des rituels | jours cochés ÷ jours attendus, tous rituels confondus ; attendus = fréquence ramenée aux jours écoulés depuis le lundi (ou depuis la création du rituel), comme dans la vue Cap ; un rituel ne compte pas plus de jours que ceux attendus. « Aucun rituel » s'il n'y a rien à tenir |
| Jalons atteints | jalons dont la date d'atteinte tombe dans la semaine |

Sous chaque chiffre : l'écart avec la semaine précédente (+3, −20 min, +11 pts). La semaine en cours
s'arrête à aujourd'hui ; une semaine future vaut zéro.

**Observations** (trois au plus, chacune cite ses données ; ce sont des faits, jamais des causes) :
1. la tâche à faire la plus reportée, si elle l'a été au moins 2 fois (« « Réviser le chapitre 3 »
   reportée 3 fois ») ; elle vient avec une **suggestion**, affichée à part : la découper ou retirer sa date ;
2. le rituel le moins tenu de la semaine, s'il avait au moins 2 jours attendus (« Lecture : 2 jours sur
   5 attendus ») ;
3. le meilleur créneau de deux heures sur les 28 derniers jours : au moins 5 sessions, et 3 dans ce
   créneau (« 9 h à 11 h (4 sessions sur 6) ») ;
4. ce qui arrive la semaine suivante : premier événement, ou jalon à échéance (« Semaine prochaine :
   Partiels le mercredi 23 décembre »).

Les règles 1 à 3 attendent **7 jours d'usage** (comptés depuis la première trace : tâche créée hors
exemples, rituel coché, session de Focus ou journée) ; avant, le Bilan affiche « Données insuffisantes ».
La règle 4 est un fait d'agenda : elle s'affiche dès le début.

**Calcul vérifié à la main** (jeu d'exemple du test `chiffres_verifies_a_la_main`, semaine du lundi 14
au dimanche 20 décembre 2026, vue le jeudi 17) :

| Donnée | Calcul | Résultat |
|---|---|---|
| Tâches : A finie le 13/12 à 23 h 30 UTC (= 14/12 à 0 h 30 à Douala), B le 16/12, C le 09/12, D non finie | A et B dans la semaine | **2** (semaine précédente : C, **1** → écart +1) |
| Focus : 25 min lundi, 50 min mercredi ; 20 min le 10/12 | 25 + 50 | **75 min** (précédente **20** → +55 min) |
| Lecture tous les jours, cochée lun., mar., jeu. ; Sport 3 fois par semaine, coché lun., mar., mer. | lun.→jeu. = 4 jours. Lecture : 4 attendus, 3 faits. Sport : arrondi(3 × 4 ÷ 7) = 2 attendus, 3 cochés mais 2 comptés. (3 + 2) ÷ (4 + 2) = 5 ÷ 6 | **83 %** (précédente : 0 sur 7 + 3 → **0 %**) |
| Jalon J1 atteint le 15/12, J0 le 08/12 | J1 | **1** (précédente **1** → =) |
| Focus par jour | lun. 25, mar. 0, mer. 50, jeu.→dim. 0 | 25 · 0 · 50 · 0 · 0 · 0 · 0 |

**Vue Bilan** (touche 4, sous un trait dans le rail ; elle prend la place de Statistiques, Budget et
Focus restent) : flèches pour les semaines passées, quatre chiffres en Instrument Serif qui montent de
0 à leur valeur à l'arrivée (courbe standard, 600 ms), graphique du focus par jour qui remplit la carte
(la barre d'aujourd'hui en or, les autres en surface claire ; elles montent en 700 ms), observations
puis suggestions, étiquetées.

**Revue de la semaine.** Du dimanche 17 h au lundi midi, une carte « Faire la revue » s'affiche en haut
du Bilan ; le reste du temps, un bouton discret « Revue de la semaine » permet de l'ouvrir quand même.
Trois écrans : 1. ce qui est fait (cercle or qui se trace, liste qui apparaît une ligne après l'autre) ;
2. ce qui glisse (tâches en retard ou reportées 2 fois et plus) : « Lundi » (planifiée lundi prochain),
« Sans date » (retire jour prévu et échéance), « Supprimer », chacun avec Annuler ; 3. jusqu'à trois
tâches ou jalons pour la semaine qui commence. Enregistré dans `revues_semaine`, relu après
redémarrage ; affiché en tête de la vue Semaine (« Les trois de la semaine », barrés une fois faits).

Limite connue : « Annuler » après « Lundi » remet la tâche à son jour, mais le report déjà compté
reste compté (comme pour un glisser-déposer annulé dans la Semaine).

## Retour de Clive du 24/12 : animations du pourcentage et de la tâche barrée

- Il ne voyait aucun mouvement : les effets d'animation de Windows sont coupés sur son PC et Anymus
  suivait ce réglage. Nouveau réglage dans Réglages, « Animations » : Toujours (par défaut),
  Suivre Windows, Jamais. Il est posé sur `<html data-animations>` et lu par le CSS et par
  `src/lib/mouvement.ts`. Les réglages de Windows ne sont pas modifiés.
- Courbe : la courbe « standard » de Material Design, `cubic-bezier(0.4, 0, 0.2, 1)`, pour ce qui
  change sur place (départ en douceur, accélération, arrivée en douceur). Durées dans la plage
  recommandée par Material et Fluent (de 200 à 600 ms selon la taille du changement) :
  600 ms pour le pourcentage et l'anneau (dans les deux sens), 450 ms pour le trait qui barre une
  tâche, 250 ms pour le trait qui se retire (un retour est plus court qu'une arrivée).
- Le trait est un fond de 1 px sur le texte : sur un titre de plusieurs lignes (Semaine), il barre
  une ligne après l'autre.
- Au passage : dans la Semaine, le bouton « Focus » se pose sur le coin de la carte au lieu de
  rétrécir le titre.

## Retour de Clive du 24/12 (soir) : passages entre vues et survols

- Passage de Semaine à Jour : la colonne du jour se transformait en page Jour (même
  view-transition-name), ce qui étirait les textes en géant pendant le mouvement. Remplacé, pour
  tous les passages entre vues, par le « fondu enchaîné » de Material Design : l'ancienne vue
  s'efface en 90 ms, puis la nouvelle apparaît en 210 ms avec un léger zoom (de 1,03 quand on prend
  du recul, de 0,97 quand on se rapproche). Les deux vues ne se superposent jamais.
- Bouton « Nouvelle tâche » (et tout bouton principal) : le survol générique remplaçait le dégradé
  par une surface sombre sous un texte foncé. Le dégradé reste et s'éclaircit un peu. Vérifié avec
  les quatre accents.
- Survols ajoutés : sélecteur Semaine / Mois, listes déroulantes, cartes de tâche et d'événement de
  la Semaine, pastilles d'événement du Mois, lignes de tâche du Jour, « Terminées sans jour » et
  « Caps repliés », noms des rituels, case cochée. Relevé fait automatiquement sur chaque vue.

## Étape 11 : finitions Windows, premier lancement guidé, installateur (25/12)

- Fenêtre sans cadre Windows (`decorations: false`, `transparent: true`). Barre de titre intégrée
  (`src/composants/BarreTitre.tsx`) : zone de glissement (double-clic pour agrandir, accrochage
  Windows conservé), boutons Réduire, Agrandir / Restaurer, Fermer. Mica sombre sous Windows 11
  (numéro de build ≥ 22000, `src-tauri/src/bureau.rs`) ; le fond de l'interface devient alors
  `--fond-mica`. Sous Windows 10, fond opaque #0A0A0C.
- Zone de notification : clic gauche = ouvrir ; menu Ouvrir, Capturer, Focus 25 min, Quitter.
  Réglage « Fermer la fenêtre la range près de l'horloge » (coupé par défaut).
- Raccourci global (Ctrl + Maj + Espace par défaut), modifiable dans Paramètres > Windows : il
  montre Anymus et ouvre la capture depuis n'importe quelle application. Le nouveau raccourci est
  enregistré avant de libérer l'ancien ; s'il est pris par une autre application, l'ancien reste.
- Démarrage avec Windows : extension autostart, coupé par défaut.
- Notifications (`src-tauri/src/rappels.rs`, vérification toutes les 20 s) : fin d'une session de
  Focus (activée par défaut), rappel du rituel du matin à l'heure choisie (coupé par défaut, rien si
  le rituel est déjà fait), 10 minutes avant un événement (coupé par défaut). Chaque notification se
  coupe dans Paramètres > Notifications ; bouton « Envoyer une notification d'essai » qui demande
  l'autorisation si besoin.
- Premier lancement guidé (`src/composants/PremierLancement.tsx`, `src-tauri/src/accueil.rs`),
  seulement sur une base neuve : prénom, premier cap, trois rituels (suggestions ou écrits).
  Il remplace les six rituels imposés et les données d'exemple ; le lien « Explorer avec des données
  d'exemple » les garde (marquées, supprimables). Une base qui a déjà des données ne le voit jamais
  (vérifié sur la copie de la vraie base).
- Écran de lancement : l'anneau du logo se trace en 600 ms puis s'efface.
- CSP stricte : aucune ressource extérieure (`default-src 'self'`), polices locales.
- Installateur NSIS en français, installation pour l'utilisateur courant (sans droits
  administrateur). Les données restent dans `%APPDATA%\com.anymus.app`, hors du dossier installé.
- Version de développement seulement : la variable `ANYMUS_DOSSIER_DONNEES` pointe vers une base
  d'essai (sert à tester le premier lancement sans toucher à la vraie base).
- Nouvelles dépendances : fonctionnalité `tray-icon` de Tauri, `tauri-plugin-notification`,
  `tauri-plugin-autostart`, `tauri-plugin-global-shortcut`.

La refonte V2.5 est terminée.

