// Appels vers la partie Rust (base SQLite). Chaque fonction correspond à une commande de src-tauri/src/lib.rs.
import { invoke } from "@tauri-apps/api/core";

export type Priorite = "basse" | "normale" | "elevee" | "urgente";
export type Statut = "a_faire" | "en_cours" | "termine";

export const PRIORITES: Priorite[] = ["basse", "normale", "elevee", "urgente"];
export const STATUTS: Statut[] = ["a_faire", "en_cours", "termine"];
export const ACCENTS = ["or", "violet", "cyan", "bleu", "rouge", "vert"] as const;
export type Accent = (typeof ACCENTS)[number];
export type Langue = "fr" | "en";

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
}

export interface SaisieTache {
  titre: string;
  description: string;
  priorite: Priorite;
  echeance: string | null;
  categorie: string;
  statut: Statut;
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

export interface PrioriteJour {
  date: string;
  rang: number;
  texte: string;
  faite: boolean;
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
}

export type Parametres = Record<string, string>;

export const api = {
  infos: () => invoke<InfosApp>("infos_app"),

  taches: () => invoke<Tache[]>("taches_lister"),
  creerTache: (saisie: SaisieTache) => invoke<Tache>("tache_creer", { saisie }),
  modifierTache: (id: number, saisie: SaisieTache) => invoke<Tache>("tache_modifier", { id, saisie }),
  deplacerTache: (id: number, statut: Statut) => invoke<Tache>("tache_deplacer", { id, statut }),
  supprimerTache: (id: number) => invoke<void>("tache_supprimer", { id }),

  evenements: () => invoke<Evenement[]>("evenements_lister"),
  creerEvenement: (saisie: SaisieEvenement) => invoke<Evenement>("evenement_creer", { saisie }),
  modifierEvenement: (id: number, saisie: SaisieEvenement) =>
    invoke<Evenement>("evenement_modifier", { id, saisie }),
  supprimerEvenement: (id: number) => invoke<void>("evenement_supprimer", { id }),

  priorites: (date: string) => invoke<PrioriteJour[]>("priorites_lister", { date }),
  definirPriorite: (priorite: PrioriteJour) => invoke<PrioriteJour>("priorite_definir", { priorite }),

  parametres: () => invoke<Parametres>("parametres_lire"),
  definirParametre: (cle: string, valeur: string) => invoke<void>("parametre_definir", { cle, valeur }),

  demoCompter: () => invoke<ResumeDemo>("demo_compter"),
  demoEffacer: () => invoke<void>("demo_effacer"),

  exporter: (chemin: string) => invoke<void>("export_ecrire", { chemin }),
  importApercu: (chemin: string) => invoke<ResumeImport>("import_apercu", { chemin }),
  importAppliquer: (chemin: string) => invoke<void>("import_appliquer", { chemin }),
};
