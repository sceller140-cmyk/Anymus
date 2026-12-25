# Anymus — plan de travail (15/12/2026)

Version complète et à jour : https://claude.ai/artifact/Qtf2N9QWBiZkcyT2eyv9Pi

Anymus se construit en 7 étapes successives (socle, puis V1 à V6). Une étape ne commence que lorsque
la précédente démarre sans erreur et a conservé les données après plusieurs redémarrages.
Les prompts sont dans `docs/cahier-de-conception.md` (section 5).

| Étape | Livre | Condition pour passer à la suite |
| --- | --- | --- |
| 0. Socle | Tauri + React + TypeScript en fenêtre Windows, Git | `npm run tauri dev` ouvre une fenêtre sans erreur |
| V1. Cœur | Accueil, Tâches (Kanban), Agenda, Paramètres, SQLite | Données conservées après fermeture ; export/import OK |
| V2. Objectifs et habitudes | Objectifs hiérarchiques, 6 habitudes, séries | Données V1 intactes après migration |
| V2.5. Refonte premium | Design noir et or, logo Orbite, 4 vues (Jour, Semaine, Cap, Bilan), capture Ctrl K, Focus en calque ; Focus et Budget gardés dans le rail (choix de Clive), Bilan à la place de Statistiques. **Refonte terminée (25/12/2026)** : les 11 étapes sont faites (design, accueil, rail, données partagées et « Annuler », vue Jour, capture Ctrl K, caps et jalons, vues Semaine et Cap, Focus en calque, Bilan et revue de la semaine, finitions Windows avec premier lancement guidé et installateur). Détail : `docs/refonte-v2-5.md` | Chaque étape : build et tests passent, données V1/V2 intactes |
| V3. Focus (fait) | Pomodoro, mode Focus, interruptions déclarées (intégré à la V2.5, étape 9 : fait) | Pause + fermeture + réouverture = bonne durée |
| V4. Budget | Transactions FCFA, limites, épargne | Totaux = calcul manuel sur 10 transactions |
| V5. Statistiques | Remplacée par le Bilan de la V2.5 (étape 10) : chiffres de la semaine, observations et suggestions à base de règles | Chaque observation cite ses données (fait) |
| V6. Finition | Widgets, sauvegardes, installateur (installateur, zone de notification, raccourci global et notifications faits à l'étape 11 de la V2.5 ; restent les widgets) | Installation sur le laptop, données retrouvées |
| Après la fin. Serveur MCP | Un serveur MCP local pour relier Anymus à Claude et l'aider à gérer tâches, journées et caps (idée de Clive, 24/12/2026). À faire seulement quand l'app sera terminée | À définir à ce moment-là, en gardant les données 100 % locales |

## Avant de commencer
Node.js LTS, Microsoft C++ Build Tools (« Développement desktop en C++ »), WebView2, Rust (rustup, MSVC), Git.
Voir https://v2.tauri.app/start/prerequisites/

## Boucle de chaque étape
1. Commit Git avant de commencer.
2. Export JSON des données (dès la V1).
3. Donner le prompt à l'agent (lire CLAUDE.md d'abord).
4. Tester la condition de passage.
5. Commit si tout va bien.
6. Utiliser l'app quelques jours, noter bugs et envies dans `docs/retours.md`.
7. Commencer l'étape suivante par ces retours.

## Ajouts retenus
- `CLAUDE.md` à la racine (règles permanentes pour l'agent).
- Sauvegarde automatique datée de la base dès la V1 (7 dernières gardées).
- Montants FCFA en entiers (V4).
- Dates des habitudes en date locale AAAA-MM-JJ (V2).
- Raccourci clavier global de saisie rapide (V3), icône zone de notification et lancement au démarrage (V6).
