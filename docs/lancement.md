# Lancer Anymus

## Première fois (ou après un `git clone`)
Dans PowerShell, depuis le dossier du projet :

```powershell
npm install
```

## Lancer l'application en développement
```powershell
npm run tauri dev
```
La première compilation Rust prend plusieurs minutes ; les suivantes quelques secondes.
Une fenêtre « Anymus » s'ouvre. Les modifications de l'interface (`src/`) s'affichent
aussitôt ; celles de la partie Rust (`src-tauri/`) relancent l'application.
Pour arrêter : fermer la fenêtre ou `Ctrl+C` dans PowerShell.

## Fabriquer l'installateur Windows (plus tard, V6)
```powershell
npm run tauri build
```
L'installateur se trouve ensuite dans `src-tauri/target/release/bundle/`.

## Où est quoi
| Dossier / fichier | Rôle |
| --- | --- |
| `src/` | Interface (React + TypeScript) |
| `src-tauri/` | Partie native Windows (Rust, Tauri) |
| `src-tauri/tauri.conf.json` | Nom, fenêtre, identifiant de l'app |
| `src-tauri/capabilities/` | Permissions accordées à l'interface |
| `src-tauri/icons/` | Icônes (provisoires, celles de Tauri) |
| `src/pages/` | Écrans : Accueil, Tâches, Agenda, Objectifs, Habitudes, Paramètres, modules à venir |
| `src/composants/` | Éléments réutilisables (rail de navigation, onglets, modales, formulaires de tâche, d'événement, d'objectif et d'habitude, icônes) |
| `src/i18n/` | Textes de l'interface : `fr.ts` (français seulement depuis la V2.5) |
| `src/lib/` | Appels à la base (`api.ts`) et calculs de dates (`dates.ts`) |
| `src-tauri/src/db.rs` | Base SQLite : migrations, sauvegarde au démarrage, données d'exemple |
| `src-tauri/src/modele.rs` | Tâches, événements, priorités du jour, paramètres (avec validation) |
| `src-tauri/src/objectifs.rs` | Objectifs hiérarchiques, étapes, calcul de la progression (V2) |
| `src-tauri/src/habitudes.rs` | Habitudes, jours cochés, séries et taux de réussite (V2) |
| `src-tauri/src/jours.rs` | Calculs sur les dates AAAA-MM-JJ (semaines, mois) |
| `src-tauri/src/export.rs` | Export et import JSON |
| `docs/` | Documentation du projet (`retours.md` : tes retours d'utilisation) |

## Où sont mes données ?
Hors du dossier du projet (donc jamais envoyées sur GitHub) :

- Base : `%APPDATA%\com.anymus.app\anymus.db`
- Sauvegardes automatiques : `%APPDATA%\com.anymus.app\sauvegardes\`
  (une copie datée à chaque démarrage, les 7 dernières sont gardées ; une copie
  « avant-import » est aussi faite avant chaque import JSON).

Pour ouvrir ce dossier : touche Windows + R, taper `%APPDATA%\com.anymus.app`, Entrée.
Les chemins exacts sont aussi affichés dans Paramètres.

## Lancer les tests automatiques
```powershell
cd src-tauri; cargo test; cd ..
```
Ils vérifient la base (migrations, redémarrages, sauvegardes, export puis import),
les objectifs (hiérarchie, progression) et les habitudes (séries, taux de réussite).

La lecture du français de la capture rapide (Ctrl K) a ses propres tests, lancés par Node
(aucun outil à installer en plus) :
```powershell
npm test
```
Ce qui reste à tester à la main : `docs/tester-la-v1.md` et `docs/tester-la-v2.md`.

## Disque C presque plein
Si `npm install` affiche `ENOSPC`, le disque C est plein (caches npm et Cargo).
Solution de secours : placer ces caches sur D avant la commande, dans la même fenêtre PowerShell :

```powershell
$env:npm_config_cache="D:\DevCache\npm"; $env:CARGO_HOME="D:\DevCache\cargo"; $env:TEMP="D:\DevCache\tmp"; $env:TMP="D:\DevCache\tmp"
```
