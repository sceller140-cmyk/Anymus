# Personal Command Center — Cahier de conception et prompts de développement

> **Projet :** application Windows personnelle de productivité  
> **Nom provisoire :** Personal Command Center  
> **Objectif :** disposer d'un centre de pilotage quotidien élégant, pratique et évolutif, sans devoir savoir programmer.

---

## 1. Vision générale

Créer une **application Windows native ou installable**, utilisable principalement sur laptop, qui rassemble en un seul endroit l'organisation des journées, les tâches, les objectifs, les habitudes, la concentration, le budget et les statistiques personnelles.

L'application doit être :
- simple à utiliser et compréhensible sans connaissances en programmation ;
- élégante, sophistiquée et visuellement cohérente ;
- locale et privée, sans compte ni serveur obligatoire ;
- persistante : les données restent disponibles après fermeture ;
- évolutive par versions, sans devoir tout reconstruire ;
- réellement fonctionnelle : aucun bouton décoratif ou écran fictif dans les versions livrées.

### Direction technique suggérée

Laisser l'agent de code vérifier l'environnement et proposer une architecture adaptée. Une piste raisonnable pour Windows est **Tauri + React + TypeScript**, ou une autre solution desktop justifiée par l'agent. Ne pas choisir une technologie uniquement par habitude : expliquer brièvement le choix, puis l'utiliser de façon cohérente.

Le stockage doit être local et robuste (SQLite ou solution équivalente adaptée à l'architecture). Prévoir des migrations si le schéma évolue.

---

## 2. Résumé du dashboard final souhaité

### Accueil — Command Center
La page d'accueil doit montrer immédiatement :
- la date et l'heure ;
- une vue d'ensemble de la journée ;
- les **3 priorités du jour** ;
- un message motivant ou une citation ;
- l'objectif principal à long terme ;
- la progression quotidienne ;
- les prochains événements ;
- un résumé des habitudes ;
- le temps de concentration et les distractions ;
- quelques statistiques utiles ;
- des suggestions fondées sur les données réellement enregistrées.

### Agenda
- vues journalière, hebdomadaire et mensuelle ;
- création, modification et suppression d'événements ;
- titre, description, date, horaires, catégorie et couleur ;
- possibilité d'associer un événement à une tâche ou un objectif ;
- navigation entre les dates.

### Tâches
Gestion Kanban avec trois colonnes :
- À faire ;
- En cours ;
- Terminé.

Chaque tâche peut avoir un titre, une description, une priorité, une échéance, une catégorie, une durée estimée/réelle et un objectif associé. Ajouter recherche, filtres, tri et identification des retards.

### Objectifs
Organisation hiérarchique :
- long terme ;
- annuel ;
- mensuel ;
- hebdomadaire.

Chaque objectif peut contenir une description, une échéance, des étapes, des tâches liées, un statut et une progression. Calculer la progression lorsque c'est possible, tout en permettant un ajustement manuel.

### Habitudes
Habitudes initiales :
- lecture ;
- études / programmation ;
- sport ;
- limitation des réseaux sociaux ;
- sommeil régulier ;
- activité personnelle.

Permettre d'ajouter, modifier et supprimer des habitudes, de choisir leur fréquence et leur objectif, et de les valider chaque jour. Afficher calendrier de régularité, séries consécutives, taux de réussite et historique.

### Focus & Discipline
- Pomodoro 25/5 et 50/10, plus durée personnalisée ;
- démarrer, mettre en pause, reprendre et terminer une session ;
- associer une session à une tâche ;
- enregistrer durée prévue et réelle ;
- écran Focus minimaliste ;
- objectif quotidien de concentration ;
- objectif maximal de distraction ;
- journal rapide des distractions avec catégorie et durée ;
- historique et statistiques.

**Limite importante :** l'application ne doit pas prétendre détecter automatiquement le temps passé dans les réseaux sociaux ou bloquer les applications externes sans intégration spécifique. Le suivi manuel et les sessions Focus doivent être fiables.

### Budget
Devise principale : **FCFA (XAF)**.
- revenus et dépenses ;
- transactions modifiables/supprimables ;
- catégories ;
- limites mensuelles ;
- objectifs d'épargne ;
- solde ;
- historique et graphiques.

Catégories initiales : alimentation, transport, études, loisirs, abonnements, technologie, épargne, autres.

### Statistiques & suggestions
- tâches accomplies et reportées ;
- réussite des habitudes ;
- temps de concentration ;
- distractions ;
- progression des objectifs ;
- dépenses mensuelles ;
- évolutions hebdomadaires et mensuelles.

Suggestions locales basées sur des règles : tâches fréquemment reportées, habitudes irrégulières, dépassement d'objectif de distraction, objectifs en retard, périodes productives si suffisamment de données.

Ne jamais inventer de chiffres ou tirer de conclusion avec trop peu de données.

### Paramètres
- thème sombre ;
- couleur d'accent personnalisable (or, violet, cyan, bleu, rouge, vert) ;
- affichage et disposition des widgets ;
- préférences Focus et habitudes ;
- catégories ;
- export et import de sauvegarde ;
- réinitialisation avec confirmation.

---

## 3. Style visuel

**Ambiance : élégante, sophistiquée, premium et discrète.**

- fond noir profond ou graphite ;
- surfaces légèrement plus claires ;
- typographie raffinée et lisible ;
- espacement généreux ;
- cartes sobres ;
- animations légères ;
- icônes minimalistes ;
- graphiques propres ;
- accent coloré configurable ;
- éviter les néons agressifs et la surcharge.

L'interface est d'abord optimisée pour Windows et les écrans desktop. Une adaptation plus petite peut être prévue si elle ne complique pas la version desktop.

---

## 4. Données, sauvegarde et sécurité

- Toutes les données personnelles sont stockées localement.
- Pas de compte, backend, cloud ou abonnement requis.
- Sauvegarde automatique.
- Export complet dans un fichier JSON.
- Import d'une sauvegarde avec validation et confirmation.
- Possibilité de restaurer une sauvegarde.
- Ne jamais écraser les données sans confirmation explicite.
- Les données de démonstration doivent être identifiées et faciles à supprimer.
- Prévoir une option de réinitialisation avec avertissement.

---

# 5. Prompts de développement à donner à Qwen ou Claude Code

## Comment les utiliser

1. Ouvre le dossier du projet dans **Helix**.
2. Utilise de préférence Qwen ou Claude Code comme agent de développement.
3. Donne d'abord le **Prompt 0**, puis le **Prompt 1**.
4. Une fois la première version testée et stable, passe aux versions suivantes dans l'ordre.
5. Ne lance pas toutes les phases simultanément : chaque prompt suppose que la précédente est fonctionnelle.
6. Demande à l'agent de modifier les fichiers du projet directement, de lancer les tests disponibles et de t'expliquer les commandes à exécuter.

---

## Prompt 0 — Préparer le projet et l'environnement

```text
Tu es mon développeur desktop senior. Je suis débutant et je veux créer une application Windows appelée Personal Command Center.

Avant de coder :
1. Inspecte le dossier de travail et l'environnement disponible.
2. Vérifie les outils installés (Node.js, npm, Rust si nécessaire, etc.).
3. Propose une architecture desktop adaptée à Windows, de préférence Tauri + React + TypeScript si l'environnement le permet. Si tu proposes autre chose, explique pourquoi en quelques lignes.
4. Explique très brièvement les étapes de création et les dépendances nécessaires.
5. Ne supprime et ne remplace aucun fichier existant sans me le signaler.

Ensuite, prépare le squelette du projet, les scripts de développement et une procédure de lancement claire.

Je veux une application desktop, pas simplement une page web à ouvrir manuellement. Elle doit pouvoir être lancée depuis Windows et, à terme, être empaquetée en application installable.

Ne développe pas encore toutes les fonctionnalités. Prépare un socle propre, vérifie qu'il démarre, puis indique-moi exactement comment le lancer.
```

## Prompt 1 — Première version simple : le cœur du dashboard

**But : obtenir rapidement une application utilisable et stable.** Cette version contient le shell desktop, l'accueil, les tâches, un mini-agenda et la sauvegarde locale. Les modules avancés viendront après.

```text
Développe la VERSION 1 de Personal Command Center dans le projet existant. Conserve l'architecture et les conventions déjà établies. Ne recommence pas le projet depuis zéro.

OBJECTIF
Créer une application Windows de productivité élégante, réellement fonctionnelle, simple à utiliser et persistante.

DESIGN
- Interface sombre, premium, sophistiquée.
- Fond graphite/noir, cartes sobres, typographie lisible et espacement généreux.
- Navigation latérale fixe.
- Couleur d'accent personnalisable dans les paramètres.
- Animations discrètes, pas d'effets excessifs.
- Optimisation desktop.

STRUCTURE
1. Accueil
2. Tâches
3. Agenda
4. Objectifs (placeholder propre, clairement indiqué comme non encore disponible)
5. Habitudes (placeholder propre)
6. Focus (placeholder propre)
7. Budget (placeholder propre)
8. Statistiques (placeholder propre)
9. Paramètres

ACCUEIL
Afficher :
- date du jour ;
- message de bienvenue ;
- trois priorités du jour ;
- message motivant ;
- objectif à long terme (donnée d'exemple modifiable) ;
- progression quotidienne ;
- tâches du jour ;
- prochains événements ;
- résumé simple des tâches terminées.

TÂCHES
Créer un Kanban fonctionnel :
- À faire ;
- En cours ;
- Terminé.

Chaque tâche contient :
- titre ;
- description facultative ;
- priorité (basse, normale, élevée, urgente) ;
- échéance facultative ;
- catégorie facultative ;
- état.

Actions :
- créer ;
- modifier ;
- supprimer avec confirmation ;
- changer d'état ;
- rechercher et filtrer ;
- marquer comme terminée.

AGENDA
Créer une vue simple du jour et une vue mensuelle minimale.
Permettre d'ajouter, modifier et supprimer un événement avec titre, date, heure et description.
Afficher les événements à venir sur l'accueil.

DONNÉES
- Utiliser un stockage local persistant approprié à l'application desktop.
- Les tâches et événements doivent rester présents après fermeture et redémarrage.
- Ajouter des données de démonstration réalistes au premier lancement uniquement.
- Ne jamais réinjecter les données de démonstration à chaque démarrage.
- Prévoir un bouton ou une action pour effacer les données d'exemple.

PARAMÈTRES
- Sélecteur de couleur d'accent (au moins or, violet, cyan, bleu, rouge et vert).
- Enregistrer la préférence.
- Export JSON des données de la V1.
- Import JSON avec validation et confirmation avant remplacement.

QUALITÉ
- Aucun bouton décoratif : chaque action affichée doit fonctionner.
- Formulaires avec validation et messages d'erreur clairs.
- Interface cohérente et sans écran cassé.
- Code organisé en composants réutilisables.
- Ne pas introduire de dépendances inutiles.

À LA FIN
1. Lance les vérifications/tests disponibles.
2. Corrige les erreurs que tu peux reproduire.
3. Vérifie la persistance après redémarrage.
4. Donne-moi les commandes exactes pour lancer l'application.
5. Explique en termes simples ce qui est terminé et ce qui reste pour la V2.
Ne prétends pas avoir testé une fonctionnalité si tu ne l'as pas réellement exécutée.
```

---

## Prompt 2 — V2 : objectifs et habitudes

```text
Ajoute la VERSION 2 à Personal Command Center, sans casser les fonctionnalités de la V1.

OBJECTIFS
Créer un module d'objectifs hiérarchiques :
- long terme ;
- annuel ;
- mensuel ;
- hebdomadaire.

Chaque objectif possède titre, description, dates, statut, progression et étapes.
Permettre de relier des tâches à un objectif.
Calculer la progression à partir des étapes ou tâches lorsque c'est pertinent.
Permettre aussi un ajustement manuel.
Afficher les objectifs importants sur l'accueil.

HABITUDES
Créer les six habitudes initiales :
- Lecture ;
- Études / programmation ;
- Sport ;
- Limitation des réseaux sociaux ;
- Sommeil régulier ;
- Activité personnelle.

Permettre de créer, modifier et supprimer une habitude, de définir une fréquence et un objectif, puis de la valider chaque jour.

Afficher :
- suivi quotidien ;
- calendrier de régularité ;
- séries consécutives ;
- taux de réussite hebdomadaire et mensuel ;
- historique.

DONNÉES
- Persister toutes les nouvelles données.
- Prévoir une migration ou une évolution de schéma sûre.
- Conserver les données de la V1.
- Mettre à jour l'export/import JSON pour inclure les objectifs et habitudes.
- Valider les fichiers importés.

INTERFACE
- Respecter le style premium sombre et la couleur d'accent personnalisable.
- Ajouter des résumés utiles sur l'accueil.
- Prévoir des états vides avec une explication et un bouton d'ajout.

Teste les opérations CRUD, les calculs de progression, les validations quotidiennes et la persistance. Termine par un compte rendu et les instructions de lancement.
```

## Prompt 3 — V3 : Focus et discipline

```text
Ajoute la VERSION 3 : le module Focus & Discipline.

CHRONOMÈTRE
- Pomodoro 25 minutes de travail / 5 minutes de pause.
- Pomodoro 50 / 10.
- Durées personnalisables.
- Démarrer, pause, reprendre, terminer et annuler.
- Gestion correcte du temps même si l'application est minimisée ou redémarrée : ne pas dépendre uniquement d'un compteur qui s'incrémente à chaque seconde.
- Notifications desktop si l'environnement les permet et si leur permission est accordée.

SESSIONS
- Associer une session à une tâche facultative.
- Enregistrer début, fin, durée et résultat.
- Afficher le temps de concentration du jour et de la semaine.

MODE FOCUS
Créer un écran minimaliste qui affiche tâche actuelle, chronomètre, progression et commandes essentielles.

DISTRACTIONS
- Définir un objectif quotidien maximal.
- Enregistrer rapidement une distraction, sa catégorie et sa durée.
- Consulter l'historique.
- Comparer le temps déclaré à l'objectif.

STATISTIQUES
Afficher sessions terminées, temps de concentration et distractions.

IMPORTANT
Ne prétends pas mesurer automatiquement l'utilisation de réseaux sociaux ou bloquer des applications externes. Les distractions sont déclarées manuellement dans cette version.

Persiste toutes les données, mets à jour les sauvegardes et vérifie les scénarios pause/reprise/fermeture. Ne casse aucune fonctionnalité existante.
```

## Prompt 4 — V4 : budget

```text
Ajoute la VERSION 4 : le module Budget, en FCFA (XAF).

TRANSACTIONS
Permettre d'ajouter, modifier et supprimer :
- revenus ;
- dépenses.

Chaque transaction contient montant, date, catégorie et description facultative.

CATÉGORIES INITIALES
- Alimentation ;
- Transport ;
- Études ;
- Loisirs ;
- Abonnements ;
- Technologie ;
- Épargne ;
- Autres.

FONCTIONNALITÉS
- solde calculé ;
- revenus du mois ;
- dépenses du mois ;
- limites budgétaires par catégorie ;
- objectifs d'épargne ;
- historique filtrable ;
- graphiques de répartition ;
- comparaison mensuelle.

RÈGLES
- Utiliser des calculs fiables et éviter les erreurs d'arrondi.
- Afficher les montants en XAF.
- Valider les montants et dates.
- Signaler les dépassements de budget sans supprimer ni modifier les transactions.
- Persister les données.
- Mettre à jour export/import JSON.
- Conserver toutes les fonctionnalités précédentes.

Teste les calculs sur des exemples connus et explique-moi les résultats.
```

## Prompt 5 — V5 : statistiques et suggestions intelligentes

```text
Ajoute la VERSION 5 : Statistiques & Intelligence locale.

STATISTIQUES
Créer une page claire avec :
- tâches terminées, en retard et reportées ;
- taux de réussite des habitudes ;
- temps de concentration ;
- temps de distraction ;
- progression des objectifs ;
- dépenses mensuelles ;
- évolutions hebdomadaires et mensuelles.

SUGGESTIONS
Créer un moteur de règles locales qui peut :
- repérer les tâches souvent reportées ;
- signaler les habitudes irrégulières ;
- détecter un dépassement d'objectif de distraction ;
- signaler un objectif en retard ;
- identifier les périodes les plus productives si assez de données existent ;
- suggérer une réduction de charge si trop de tâches importantes sont prévues.

EXIGENCES DE FIABILITÉ
- Les suggestions doivent être explicables et basées sur les données enregistrées.
- Ne jamais inventer de statistiques.
- Afficher « données insuffisantes » lorsque nécessaire.
- Distinguer clairement une observation d'une suggestion.
- Ne pas présenter une corrélation comme une causalité.
- Ne pas envoyer de données à un service externe.

Ajouter les suggestions pertinentes à l'accueil sans le surcharger. Conserver les fonctionnalités et la persistance existantes. Tester les règles avec des données d'exemple.
```

## Prompt 6 — V6 : personnalisation, sauvegardes et finition

```text
Effectue la VERSION 6 : personnalisation, fiabilité et finition de Personal Command Center.

PERSONNALISATION
- Déplacer et réorganiser les widgets de l'accueil.
- Masquer ou réafficher les widgets.
- Restaurer la disposition par défaut.
- Conserver la disposition choisie.
- Améliorer les paramètres de couleur et d'affichage.

SAUVEGARDES
- Export JSON complet de toutes les données.
- Import JSON avec validation de structure et version.
- Confirmation explicite avant remplacement.
- Messages d'erreur compréhensibles.
- Prévoir une stratégie de migration des sauvegardes anciennes.
- Ajouter une sauvegarde locale datée si cela est sûr et simple.

FINITION
- Vérifier tous les boutons, menus, formulaires et raccourcis.
- Corriger les problèmes d'affichage et de navigation.
- Améliorer les états vides, confirmations et messages d'erreur.
- Vérifier la persistance après fermeture.
- Vérifier les calculs et les dates.
- Supprimer les données fictives de production, tout en conservant une option de démonstration.
- Préparer la génération d'un installateur Windows.

Ne refactorise pas massivement sans nécessité. Préserve les fonctionnalités existantes et signale tout risque ou changement important.

À la fin, fournis :
1. un résumé des améliorations ;
2. les tests réellement exécutés et leurs résultats ;
3. les éventuels problèmes restants ;
4. les instructions de lancement ;
5. la procédure de génération de l'application installable Windows.
```

---

## 6. Ordre de réalisation recommandé

- **Étape 0 :** préparer l'environnement et le projet.
- **V1 :** accueil, tâches, agenda simple, stockage local.
- **V2 :** objectifs et habitudes.
- **V3 :** Focus et discipline.
- **V4 :** budget.
- **V5 :** statistiques et suggestions.
- **V6 :** personnalisation, sauvegardes et finition.

Ne passe à la phase suivante que lorsque la précédente démarre correctement et que tes données sont conservées.

## 7. Règles importantes pour travailler avec l'agent de code

- Toujours travailler dans le même dossier de projet.
- Ne pas demander une réécriture complète à chaque version.
- Faire une sauvegarde du projet avant une modification importante.
- Demander à l'agent de lancer les tests et de distinguer les tests exécutés des tests non exécutés.
- Lire les instructions de lancement avant de fermer la session.
- Garder une copie exportée des données personnelles.
- Ne jamais accepter une suppression de données sans comprendre ce qui sera supprimé.

---

## Résultat final visé

Une application Windows personnelle, élégante et privée, qui devient progressivement ton **centre de pilotage quotidien** : elle t'aide à savoir quoi faire, à suivre tes objectifs, à limiter les distractions, à mesurer tes progrès et à gérer tes finances, tout en restant sous ton contrôle.
