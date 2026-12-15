# Anymus — consignes pour l'agent de code

À lire au début de chaque séance. Le détail fonctionnel est dans `docs/cahier-de-conception.md`,
l'ordre des étapes dans `docs/plan-de-travail.md`.

## Le projet
- Application Windows personnelle de productivité, nom définitif : **Anymus** (le cahier dit encore
  « Personal Command Center » : utiliser Anymus partout).
- Utilisateur débutant en programmation : expliquer simplement, donner les commandes exactes.
- Interface en français. Fuseau horaire : Afrique/Douala (UTC+1, sans heure d'été).
- Données 100 % locales, aucun compte, aucun serveur, aucun envoi de données à l'extérieur.

## Stack (à confirmer au Prompt 0)
- Tauri 2 + React + TypeScript, stockage SQLite local avec migrations versionnées.
- Ne pas ajouter de dépendance sans raison claire.

## Conventions de données
- Dates « jour » (habitudes, journées, priorités) stockées en date locale `AAAA-MM-JJ`.
- Montants en FCFA (XAF) stockés en **entiers** (pas de centimes, pas de flottants).
- Données de démonstration marquées comme telles et supprimables ; jamais réinjectées.
- Toute migration conserve les données existantes ; sauvegarde datée de la base avant migration.

## Règles de travail
- Ne jamais repartir de zéro : faire évoluer le projet existant.
- Ne supprimer ni remplacer aucun fichier existant sans le signaler.
- Aucun bouton décoratif : tout ce qui est affiché fonctionne.
- Distinguer les tests réellement exécutés de ceux qui ne l'ont pas été.
- Ne pas placer d'exports de données personnelles dans ce dossier (suivi par Git).
- Fichiers de documentation dans `docs/`.
- Commits et PR : aucune ligne « Co-Authored-By » ni mention de l'agent (dépôt public GitHub).
