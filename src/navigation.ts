// Navigation d'Anymus (V2.5) : une échelle de temps plutôt qu'un menu.
// Jour (1) → Semaine (2) → Cap (3). Focus, Budget et Statistiques restent dans le rail
// jusqu'à leur version ; les Réglages sont en bas.

/** Les vues affichées dans le rail. */
export type Vue = "jour" | "semaine" | "cap" | "focus" | "budget" | "statistiques" | "parametres";

/** Les anciennes pages, toujours utilisées pour naviguer depuis l'accueil (« Voir les tâches »…). */
export type Page =
  | "accueil"
  | "taches"
  | "agenda"
  | "objectifs"
  | "habitudes"
  | "focus"
  | "budget"
  | "statistiques"
  | "parametres";

export type OngletSemaine = "taches" | "agenda";
export type OngletCap = "objectifs" | "habitudes";

/** Les trois vues de l'échelle de temps, dans l'ordre du rail et de leurs touches 1, 2, 3. */
export const ECHELLE = ["jour", "semaine", "cap"] as const;

/** Modules pas encore disponibles et version prévue. */
export const MODULES_A_VENIR = { focus: "V3", budget: "V4", statistiques: "V5" } as const;
export type ModuleAVenir = keyof typeof MODULES_A_VENIR;

/** Place de chaque vue sur l'échelle : sert à choisir le sens du zoom. */
export const HORIZON: Record<Vue, number> = { jour: 0, semaine: 1, cap: 2, focus: 3, budget: 3, statistiques: 3, parametres: 4 };

export interface Destination {
  vue: Vue;
  semaine?: OngletSemaine;
  cap?: OngletCap;
}

/** Traduit une ancienne page en vue (et onglet). */
export function destination(p: Page): Destination {
  switch (p) {
    case "accueil":
      return { vue: "jour" };
    case "taches":
    case "agenda":
      return { vue: "semaine", semaine: p };
    case "objectifs":
    case "habitudes":
      return { vue: "cap", cap: p };
    default:
      return { vue: p };
  }
}
