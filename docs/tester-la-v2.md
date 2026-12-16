# Tester la V2 d'Anymus (objectifs et habitudes)

À faire après `npm run tauri dev`, pour valider le passage à la V3.
Coche au fur et à mesure ; note tout problème dans `docs/retours.md`.

## Ce que l'agent a réellement vérifié (16/12/2026)
- `cargo test` : 25 tests passent, dont :
  - **migration V1 → V2** : une base V1 remplie (tâches, événements, priorités, paramètres)
    garde exactement les mêmes données après la migration ; la sauvegarde datée est faite
    **avant** la migration (elle est encore en version 1) ;
  - **une semaine d'habitudes cochées** (lundi 7 au dimanche 13/12/2026) : série de 7 jours,
    100 % sur la semaine ; le lundi suivant la série tient encore, le mardi elle est cassée ;
    semaine à trou (6 jours sur 7 = 86 %) ; habitude « 3 fois par semaine » (séries en semaines) ;
  - objectifs : création, validations, hiérarchie (un parent est toujours d'un niveau
    supérieur), progression par étapes, tâches liées et sous-objectifs, ajustement manuel,
    suppression qui détache sans supprimer les tâches ni les sous-objectifs ;
  - habitudes : 6 habitudes de départ créées une seule fois, jour futur refusé, suppression
    de l'historique avec l'habitude ;
  - export JSON puis import : objectifs, étapes, habitudes et jours cochés identiques ;
    un ancien export de la V1 s'importe toujours ; un fichier aux liens incohérents est refusé.
- Migration testée sur une **copie** de ta vraie base (jamais l'originale) : 6 tâches,
  4 événements et paramètres identiques après migration, 6 habitudes ajoutées.
- `npm run build` : l'interface compile sans erreur TypeScript.
- Captures d'écran des pages Accueil, Habitudes (semaine en cours et précédente) et Objectifs
  dans Chrome, **avec des données simulées** : les jours cochés s'affichent dans les bonnes colonnes.

## Ce qui n'a pas encore été testé à la main (clics dans la vraie fenêtre)
1. **Premier lancement de la V2** : tes tâches, événements et réglages de la V1 sont toujours là.
   Paramètres → « Dernière sauvegarde » montre une copie datée de ce démarrage.
2. **Habitudes** : les 6 habitudes de départ sont présentes. Coche aujourd'hui, décoche,
   recoche. Va à la semaine précédente (flèche ←) et coche des jours passés. Ouvre le détail
   d'une habitude (clic sur son nom) : calendrier de régularité, historique, record.
   Crée, modifie (fréquence « 3 fois par semaine »), puis supprime une habitude.
3. **Une semaine complète** : coche une habitude chaque jour pendant 7 jours (ou rattrape les
   jours passés) et vérifie la série, le taux de la semaine et celui du mois.
4. **Objectifs** : crée un objectif long terme, puis un annuel qui en fait partie (bouton +),
   puis un mensuel. Ajoute des étapes, coche-les : la progression bouge. Passe en
   « Fixée à la main », règle le curseur, enregistre. Coche « Important » : il apparaît sur
   l'Accueil. Supprime un objectif : ses sous-objectifs restent.
5. **Lien tâches ↔ objectifs** : dans Tâches, ouvre une tâche, choisis un objectif, enregistre :
   l'étiquette ◎ apparaît sur la carte. Termine la tâche : la progression de l'objectif monte.
   Depuis un objectif, « Nouvelle tâche liée ».
6. **Accueil** : carte « Habitudes du jour » (cocher depuis l'accueil) et « Objectifs importants ».
7. **Langue** : passe en anglais dans Paramètres, vérifie Objectifs et Habitudes, reviens en français.
8. **Export / import** : exporte en JSON, puis importe ce fichier : le résumé cite objectifs,
   habitudes et jours cochés ; après l'import, tout est identique.
9. **Fermer / rouvrir** l'application plusieurs fois : objectifs et habitudes sont conservés.
