// Navigation d'Anymus (V2.5) : une échelle de temps plutôt qu'un menu.
// Jour (1) → Semaine (2) → Cap (3), puis Bilan (4), séparé par un trait parce qu'il regarde en
// arrière (étape 10 ; il remplace Statistiques). Focus (étape 9) est un calque, ouvert depuis le rail ;
// Budget reste dans le rail avec sa page « bientôt » (choix de Clive) ; les Réglages sont en bas.

/** Les vues affichées dans le rail. */
export type Vue = "jour" | "semaine" | "cap" | "bilan" | "budget" | "parametres";


/** Les trois vues de l'échelle de temps, dans l'ordre du rail et de leurs touches 1, 2, 3. */
export const ECHELLE = ["jour", "semaine", "cap"] as const;

/** Modules pas encore disponibles et version prévue. */
export const MODULES_A_VENIR = { budget: "V4" } as const;
export type ModuleAVenir = keyof typeof MODULES_A_VENIR;

/** Place de chaque vue sur l'échelle : sert à choisir le sens du zoom. */
export const HORIZON: Record<Vue, number> = { jour: 0, semaine: 1, cap: 2, bilan: 3, budget: 4, parametres: 5 };

