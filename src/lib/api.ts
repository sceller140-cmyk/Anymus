// Appels vers la partie Rust (base SQLite). Chaque fonction correspond à une commande de src-tauri/src/lib.rs.
import { invoke } from "@tauri-apps/api/core";

export type Priorite = "basse" | "normale" | "elevee" | "urgente";
export type Statut = "a_faire" | "en_cours" | "termine";

export const PRIORITES: Priorite[] = ["basse", "normale", "elevee", "urgente"];
export const STATUTS: Statut[] = ["a_faire", "en_cours", "termine"];
export const ACCENTS = ["or", "platine", "jade", "indigo"] as const;
export type Accent = (typeof ACCENTS)[number];

export interface Tache {
  id: number;
  titre: string;
  description: string;
  priorite: Priorite;
  echeance: string | null; // AAAA-MM-JJ
  categorie: string;
  statut: Statut;
  position: number;
  cree_le: string; // ISO UTC
  modifie_le: string;
  termine_le: string | null;
  demo: boolean;
  objectif_id: number | null;
  // V2.5 (étape 5) : planification dans la journée.
  jour_planifie: string | null; // AAAA-MM-JJ, jour où la tâche est prévue
  heure_debut: string | null; // HH:MM
  heure_fin: string | null;
  duree_estimee_min: number | null;
  rang_du_jour: number | null; // 1 à 3 : place parmi « les trois »
  nb_reports: number; // jour prévu repoussé à plus tard (étape 10)
}

export interface SaisieTache {
  titre: string;
  description: string;
  priorite: Priorite;
  echeance: string | null;
  categorie: string;
  statut: Statut;
  objectif_id: number | null;
  jour_planifie: string | null;
  heure_debut: string | null;
  heure_fin: string | null;
  duree_estimee_min: number | null;
  rang_du_jour: number | null;
}

/** Intention du jour et rituels du matin et du soir (V2.5, étape 5). */
export interface Journee {
  date: string;
  intention: string;
  matin_fait_le: string | null;
  soir_fait_le: string | null;
}

export interface Evenement {
  id: number;
  titre: string;
  description: string;
  date: string; // AAAA-MM-JJ
  heure_debut: string | null; // HH:MM
  heure_fin: string | null;
  cree_le: string;
  modifie_le: string;
  demo: boolean;
}

export interface SaisieEvenement {
  titre: string;
  description: string;
  date: string;
  heure_debut: string | null;
  heure_fin: string | null;
}

export interface InfosApp {
  version: string;
  dossier_donnees: string;
  dossier_sauvegardes: string;
  sauvegardes: string[];
}

export interface ResumeDemo {
  taches: number;
  evenements: number;
  objectif: boolean;
}

export interface ResumeImport {
  exporte_le: string;
  taches: number;
  evenements: number;
  priorites: number;
  objectifs: number;
  habitudes: number;
  validations: number;
}

// ----- V2 : objectifs -----

/** Ancien niveau (V2), gardé comme historique depuis l'étape 7 de la V2.5. */
export type Niveau = "long_terme" | "annuel" | "mensuel" | "hebdomadaire";
/** Un cap (but de fond) ou un jalon daté qui appartient à un cap. */
export type TypeObjectif = "cap" | "jalon";
export type StatutObjectif = "en_cours" | "en_pause" | "atteint" | "abandonne";
export const NIVEAUX: Niveau[] = ["long_terme", "annuel", "mensuel", "hebdomadaire"];
export const STATUTS_OBJECTIF: StatutObjectif[] = ["en_cours", "en_pause", "atteint", "abandonne"];

export interface Etape {
  id: number;
  objectif_id: number;
  titre: string;
  faite: boolean;
  position: number;
}

export interface Objectif {
  id: number;
  parent_id: number | null; // le cap d'un jalon
  type: TypeObjectif;
  niveau: Niveau;
  titre: string;
  description: string;
  date_debut: string | null;
  date_fin: string | null;
  statut: StatutObjectif;
  progression_manuelle: number | null;
  important: boolean;
  cree_le: string;
  modifie_le: string;
  atteint_le: string | null;
  // Calculés par la partie Rust :
  etapes: Etape[];
  progression: number;
  progression_auto: number | null;
  taches_liees: number;
  taches_terminees: number;
}

export interface SaisieObjectif {
  parent_id: number | null;
  type: TypeObjectif;
  titre: string;
  description: string;
  date_debut: string | null;
  date_fin: string | null;
  statut: StatutObjectif;
  progression_manuelle: number | null;
  important: boolean;
}

// ----- V2 : habitudes -----

export interface StatsHabitude {
  unite: "jours" | "semaines";
  serie_actuelle: number;
  meilleure_serie: number;
  faits_semaine: number;
  attendus_semaine: number;
  taux_semaine: number | null;
  faits_mois: number;
  attendus_mois: number;
  taux_mois: number | null;
  total: number;
}

export interface Habitude {
  id: number;
  nom: string;
  objectif: string;
  jours_par_semaine: number;
  position: number;
  depuis: string; // AAAA-MM-JJ
  cree_le: string;
  modifie_le: string;
  validations: string[]; // dates AAAA-MM-JJ cochées
  stats: StatsHabitude;
  cap_id: number | null; // le cap que ce rituel sert
}

export interface SaisieHabitude {
  nom: string;
  objectif: string;
  jours_par_semaine: number;
  cap_id: number | null;
}

export type Parametres = Record<string, string>;

/** Bilan de la semaine (étape 10), calculé par la partie Rust (src-tauri/src/bilan.rs). */
export interface Chiffres {
  taches_terminees: number;
  focus_min: number;
  regularite: number | null; // % ; null : aucun rituel à tenir
  jalons_atteints: number;
}

export type Observation =
  | { regle: "reportee"; titre: string; fois: number }
  | { regle: "rituel"; nom: string; faits: number; attendus: number }
  | { regle: "creneau"; debut_h: number; fin_h: number; sessions: number; total: number }
  | { regle: "semaine_prochaine"; titre: string; date: string };

export type Suggestion = { regle: "decouper"; titre: string };

export interface Bilan {
  lundi: string;
  chiffres: Chiffres;
  precedente: Chiffres;
  focus_par_jour: number[];
  jours_usage: number;
  donnees_suffisantes: boolean;
  observations: Observation[];
  suggestions: Suggestion[];
}

/** Revue de la semaine : les trois choisis (« t:12 » tâche, « j:3 » jalon) pour la semaine de ce lundi. */
export interface Revue {
  lundi: string;
  faite_le: string | null;
  choix: string[];
}

/** Session de Focus (étape 9). Horodatages UTC « AAAA-MM-JJTHH:MM:SSZ ». */
export interface SessionFocus {
  id: number;
  tache_id: number | null;
  debut: string;
  fin_prevue: string;
  fin: string | null;
  duree_prevue_min: number;
  pause_prevue_min: number;
  duree_reelle_min: number | null;
  temps_pause_s: number;
  en_pause_depuis: string | null;
  interruptions: number;
  note: string;
  resultat: "terminee" | "arretee" | null;
}

export interface TotauxFocus {
  par_tache: Record<string, number>;
  par_cap: Record<string, number>;
  jour_min: number;
}

export const api = {
  infos: () => invoke<InfosApp>("infos_app"),

  taches: () => invoke<Tache[]>("taches_lister"),
  creerTache: (saisie: SaisieTache) => invoke<Tache>("tache_creer", { saisie }),
  modifierTache: (id: number, saisie: SaisieTache) => invoke<Tache>("tache_modifier", { id, saisie }),
  deplacerTache: (id: number, statut: Statut) => invoke<Tache>("tache_deplacer", { id, statut }),
  planifierTache: (id: number, jour: string | null, rang: number | null) =>
    invoke<Tache>("tache_planifier", { id, jour, rang }),
  supprimerTache: (id: number) => invoke<void>("tache_supprimer", { id }),

  evenements: () => invoke<Evenement[]>("evenements_lister"),
  creerEvenement: (saisie: SaisieEvenement) => invoke<Evenement>("evenement_creer", { saisie }),
  modifierEvenement: (id: number, saisie: SaisieEvenement) =>
    invoke<Evenement>("evenement_modifier", { id, saisie }),
  supprimerEvenement: (id: number) => invoke<void>("evenement_supprimer", { id }),

  journee: (date: string) => invoke<Journee>("journee_lire", { date }),
  definirIntention: (date: string, intention: string) => invoke<Journee>("journee_intention", { date, intention }),
  marquerRituel: (date: string, moment: "matin" | "soir") => invoke<Journee>("journee_rituel", { date, moment }),

  objectifs: () => invoke<Objectif[]>("objectifs_lister"),
  creerObjectif: (saisie: SaisieObjectif) => invoke<unknown>("objectif_creer", { saisie }),
  modifierObjectif: (id: number, saisie: SaisieObjectif) => invoke<unknown>("objectif_modifier", { id, saisie }),
  supprimerObjectif: (id: number) => invoke<void>("objectif_supprimer", { id }),
  ajouterEtape: (objectifId: number, titre: string) => invoke<Etape>("etape_ajouter", { objectifId, titre }),
  modifierEtape: (id: number, titre: string, faite: boolean) => invoke<Etape>("etape_modifier", { id, titre, faite }),
  supprimerEtape: (id: number) => invoke<void>("etape_supprimer", { id }),

  habitudes: (jour: string) => invoke<Habitude[]>("habitudes_lister", { jour }),
  creerHabitude: (saisie: SaisieHabitude) => invoke<unknown>("habitude_creer", { saisie }),
  modifierHabitude: (id: number, saisie: SaisieHabitude) => invoke<unknown>("habitude_modifier", { id, saisie }),
  supprimerHabitude: (id: number) => invoke<void>("habitude_supprimer", { id }),
  cocherHabitude: (id: number, date: string, faite: boolean) => invoke<void>("habitude_cocher", { id, date, faite }),

  focusEnCours: () => invoke<SessionFocus | null>("focus_en_cours"),
  focusDemarrer: (tacheId: number | null, dureeMin: number, pauseMin: number) =>
    invoke<SessionFocus>("focus_demarrer", { tacheId, dureeMin, pauseMin }),
  focusPause: (id: number) => invoke<SessionFocus>("focus_pause", { id }),
  focusReprendre: (id: number) => invoke<SessionFocus>("focus_reprendre", { id }),
  focusInterruption: (id: number, note: string) => invoke<SessionFocus>("focus_interruption", { id, note }),
  focusTerminer: (id: number, resultat: "terminee" | "arretee") => invoke<SessionFocus>("focus_terminer", { id, resultat }),
  focusTotaux: (jour: string) => invoke<TotauxFocus>("focus_totaux", { jour }),

  bilan: (jour: string) => invoke<Bilan>("bilan_lire", { jour }),
  revueLire: (lundi: string) => invoke<Revue | null>("revue_lire", { lundi }),
  revueEnregistrer: (lundi: string, choix: string[]) => invoke<Revue>("revue_enregistrer", { lundi, choix }),

  parametres: () => invoke<Parametres>("parametres_lire"),
  definirParametre: (cle: string, valeur: string) => invoke<void>("parametre_definir", { cle, valeur }),

  // Bureau Windows, notifications, premier lancement (étape 11)
  fenetreInfos: () => invoke<{ mica: boolean; raccourci_actif: boolean }>("fenetre_infos"),
  raccourciDefinir: (valeur: string) => invoke<void>("raccourci_definir", { valeur }),
  demarrageLire: () => invoke<boolean>("demarrage_lire"),
  demarrageDefinir: (actif: boolean) => invoke<void>("demarrage_definir", { actif }),
  notificationEssai: () => invoke<void>("notification_essai"),
  accueilEtat: () => invoke<boolean>("accueil_etat"),
  accueilTerminer: (prenom: string, cap: string, rituels: string[]) => invoke<void>("accueil_terminer", { prenom, cap, rituels }),
  accueilExemples: () => invoke<void>("accueil_exemples"),

  demoCompter: () => invoke<ResumeDemo>("demo_compter"),
  demoEffacer: () => invoke<void>("demo_effacer"),

  exporter: (chemin: string) => invoke<void>("export_ecrire", { chemin }),
  importApercu: (chemin: string) => invoke<ResumeImport>("import_apercu", { chemin }),
  importAppliquer: (chemin: string) => invoke<void>("import_appliquer", { chemin }),
};
