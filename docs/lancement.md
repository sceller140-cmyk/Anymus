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
| `docs/` | Documentation du projet |

## Disque C presque plein
Si `npm install` affiche `ENOSPC`, le disque C est plein (caches npm et Cargo).
Solution de secours : placer ces caches sur D avant la commande, dans la même fenêtre PowerShell :

```powershell
$env:npm_config_cache="D:\DevCache\npm"; $env:CARGO_HOME="D:\DevCache\cargo"; $env:TEMP="D:\DevCache\tmp"; $env:TMP="D:\DevCache\tmp"
```
