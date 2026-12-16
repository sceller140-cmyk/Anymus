# Tester la V1 d'Anymus

À faire après `npm run tauri dev`, pour valider le passage à la V2.
Coche au fur et à mesure ; note tout problème dans `docs/retours.md`.

## Ce que l'agent a réellement vérifié
- `cargo test` : 11 tests passent (base créée, données d'exemple injectées une seule fois,
  données conservées après 3 redémarrages, rotation des 7 sauvegardes, cycle de vie
  d'une tâche, validation des événements, priorités, paramètres, effacement des exemples,
  export JSON puis import dans une base vierge = données identiques, fichier invalide refusé).
- `npm run build` : l'interface compile sans erreur TypeScript.
- Application réelle lancée deux fois : la base a été créée avec les exemples, une tâche
  ajoutée était toujours là au redémarrage, une sauvegarde datée a été créée, et les
  exemples n'ont pas été réinjectés.

## Ce qui n'a pas encore été testé à la main (clics dans la fenêtre)
1. **Accueil** : écrire 3 priorités, en cocher une, vérifier la barre de progression.
   Cliquer « Modifier » sur l'objectif à long terme, enregistrer.
2. **Tâches** : créer une tâche (titre vide → message d'erreur), la glisser d'une colonne
   à l'autre, utiliser les flèches et la coche, la modifier, la supprimer (confirmation).
   Essayer la recherche, les filtres, le tri et « En retard seulement ».
3. **Agenda** : vue Mois, cliquer un jour → vue Jour, créer un événement
   (fin avant début → message d'erreur), le modifier, le supprimer.
   Vérifier qu'il apparaît dans « Prochains événements » sur l'Accueil.
4. **Paramètres** : passer en anglais puis revenir en français, changer la couleur
   d'accent, saisir un prénom (il apparaît sur l'Accueil).
5. **Persistance** : fermer la fenêtre, relancer `npm run tauri dev` : tout est encore là.
6. **Export / import** : Exporter en JSON (ex. dans Documents, pas dans le dossier du projet),
   supprimer une tâche, Importer le fichier → confirmer → la tâche est revenue.
7. **Exemples** : « Effacer les données d'exemple », relancer : ils ne reviennent pas.
