// Magasin de données partagé (V2.5, étape 4).
// Tout est chargé une fois au démarrage (tâches, événements, objectifs, habitudes du jour et
// journée : intention, rituels du matin et du soir) ; les vues lisent ce magasin au lieu de relire la base à chaque visite.
// - Mises à jour immédiates : l'écran change tout de suite, la partie Rust confirme ensuite ; en
//   cas d'erreur, l'écran revient à l'état précédent et un message s'affiche.
// - Suppressions avec « Annuler » : l'élément disparaît tout de suite mais la suppression n'est
//   envoyée à la base qu'au bout de 5 secondes. Annuler, ou fermer l'app avant, le conserve.
// - Changement de jour (minuit, heure du Cameroun) : ce qui dépend du jour est rechargé.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useApp } from "./contexte";
import {
  api,
  type Etape,
  type Evenement,
  type Habitude,
  type Objectif,
  type Journee,
  type Statut,
  type Tache,
} from "./lib/api";
import { aujourdhui } from "./lib/dates";

export type Liste = "taches" | "evenements" | "objectifs" | "habitudes" | "journee";
const TOUTES: Liste[] = ["taches", "evenements", "objectifs", "habitudes", "journee"];

interface Donnees {
  taches: Tache[];
  evenements: Evenement[];
  objectifs: Objectif[];
  habitudes: Habitude[];
  journee: Journee;
}

export type TypeElement = "tache" | "evenement" | "objectif" | "etape" | "habitude";

/** Une suppression en attente de confirmation (5 secondes). */
export interface Suppression {
  cle: string;
  type: TypeElement;
  id: number;
  titre: string;
}

const DELAI_ANNULER_MS = 5000;

/** Une confirmation avec « Annuler » après une création (capture rapide), pendant 5 secondes. */
export interface Annonce {
  cle: string;
  texte: string;
  annuler: () => void;
}

/** Listes à relire après une suppression (les liens et les progressions changent). */
const DEPENDANCES: Record<TypeElement, Liste[]> = {
  tache: ["taches", "objectifs"],
  evenement: ["evenements"],
  objectif: ["objectifs", "taches", "habitudes"],
  etape: ["objectifs"],
  habitude: ["habitudes"],
};

const SUPPRIMER: Record<TypeElement, (id: number) => Promise<void>> = {
  tache: api.supprimerTache,
  evenement: api.supprimerEvenement,
  objectif: api.supprimerObjectif,
  etape: api.supprimerEtape,
  habitude: api.supprimerHabitude,
};

interface ValeurMagasin extends Donnees {
  /** Jour local (AAAA-MM-JJ) ; change tout seul à minuit. */
  jour: string;
  /** Vrai une fois le premier chargement terminé. */
  charge: boolean;
  recharger: (listes?: Liste[]) => Promise<void>;
  deplacerTache: (tache: Tache, statut: Statut) => Promise<void>;
  /** Planifie une tâche : jour prévu et place parmi « les trois » (null = retirer). */
  planifierTache: (tache: Tache, jour: string | null, rang: number | null) => Promise<void>;
  definirIntention: (intention: string) => Promise<void>;
  marquerRituel: (moment: "matin" | "soir") => Promise<void>;
  cocherHabitude: (h: Habitude, date: string) => Promise<void>;
  ajouterEtape: (objectifId: number, titre: string) => Promise<void>;
  modifierEtape: (etape: Etape, titre: string, faite: boolean) => Promise<void>;
  /** Après un formulaire : met la tâche (ou l'événement) à jour sans tout relire. */
  tacheEnregistree: (t: Tache) => void;
  evenementEnregistre: (e: Evenement) => void;
  supprimer: (type: TypeElement, id: number, titre: string) => void;
  suppressions: Suppression[];
  annulerSuppression: (cle: string) => void;
  /** Avant un import qui remplace tout : abandonne les suppressions en attente (rien n'est effacé). */
  abandonnerSuppressions: () => void;
  confirmerSuppression: (cle: string) => void;
  delaiAnnuler: number;
  annonces: Annonce[];
  annoncer: (texte: string, annuler: () => void) => void;
  retirerAnnonce: (cle: string) => void;
}

const Contexte = createContext<ValeurMagasin | null>(null);

const VIDE: Donnees = {
  taches: [],
  evenements: [],
  objectifs: [],
  habitudes: [],
  journee: { date: "", intention: "", matin_fait_le: null, soir_fait_le: null },
};

/** Remplace un élément par son id, ou l'ajoute s'il n'existe pas encore. */
function remplacer<T extends { id: number }>(liste: T[], el: T): T[] {
  return liste.some((x) => x.id === el.id) ? liste.map((x) => (x.id === el.id ? el : x)) : [...liste, el];
}

export function FournisseurDonnees({ children }: { children: ReactNode }) {
  const { messageErreur, notifier } = useApp();
  const [donnees, setDonnees] = useState<Donnees>(VIDE);
  const [charge, setCharge] = useState(false);
  const [jour, setJour] = useState(aujourdhui);
  const [suppressions, setSuppressions] = useState<Suppression[]>([]);
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const numeroAnnonce = useRef(0);
  const annoncer = useCallback((texte: string, annuler: () => void) => {
    const cle = `annonce:${++numeroAnnonce.current}`;
    setAnnonces((l) => [...l, { cle, texte, annuler }]);
  }, []);
  const retirerAnnonce = useCallback((cle: string) => setAnnonces((l) => l.filter((a) => a.cle !== cle)), []);
  const refDonnees = useRef(donnees);
  refDonnees.current = donnees;
  const refJour = useRef(jour);
  refJour.current = jour;

  const recharger = useCallback(
    async (listes: Liste[] = TOUTES) => {
      const j = refJour.current;
      const lire: Record<Liste, () => Promise<unknown>> = {
        taches: api.taches,
        evenements: api.evenements,
        objectifs: api.objectifs,
        habitudes: () => api.habitudes(j),
        journee: () => api.journee(j),
      };
      const uniques = [...new Set(listes)];
      const resultats = await Promise.allSettled(uniques.map((l) => lire[l]()));
      const maj: Partial<Donnees> = {};
      resultats.forEach((r, i) => {
        if (r.status === "fulfilled") (maj as Record<string, unknown>)[uniques[i]] = r.value;
        else notifier(messageErreur(r.reason), "erreur");
      });
      setDonnees((d) => ({ ...d, ...maj }));
    },
    [messageErreur, notifier],
  );

  // Premier chargement.
  useEffect(() => {
    recharger().finally(() => setCharge(true));
  }, [recharger]);

  // Minuit : le jour change sans redémarrer l'app.
  useEffect(() => {
    const id = setInterval(() => {
      const j = aujourdhui();
      if (j !== refJour.current) setJour(j);
    }, 30_000);
    return () => clearInterval(id);
  }, []);
  const premierJour = useRef(jour);
  useEffect(() => {
    if (jour === premierJour.current) return;
    premierJour.current = jour;
    recharger(["journee", "habitudes"]);
  }, [jour, recharger]);

  /**
   * Mise à jour immédiate : `appliquer` change l'écran tout de suite, puis `appel` va à la base.
   * En cas d'échec, l'écran revient à l'état d'avant, un message s'affiche, et les listes sont relues.
   */
  const optimiste = useCallback(
    async <R,>(appliquer: (d: Donnees) => Donnees, appel: () => Promise<R>, ensuite?: (d: Donnees, r: R) => Donnees, relire?: Liste[]) => {
      const avant = refDonnees.current;
      setDonnees(appliquer);
      try {
        const r = await appel();
        if (ensuite) setDonnees((d) => ensuite(d, r));
        if (relire) await recharger(relire);
      } catch (e) {
        setDonnees(avant);
        notifier(messageErreur(e), "erreur");
        await recharger(relire ?? TOUTES);
      }
    },
    [messageErreur, notifier, recharger],
  );

  const deplacerTache = useCallback(
    (tache: Tache, statut: Statut) =>
      optimiste(
        (d) => ({
          ...d,
          taches: d.taches.map((x) =>
            x.id === tache.id ? { ...x, statut, termine_le: statut === "termine" ? new Date().toISOString() : null } : x,
          ),
        }),
        () => api.deplacerTache(tache.id, statut),
        (d, maj) => ({ ...d, taches: remplacer(d.taches, maj) }),
        tache.objectif_id ? ["objectifs"] : undefined,
      ),
    [optimiste],
  );

  const planifierTache = useCallback(
    (tache: Tache, jour: string | null, rang: number | null) =>
      optimiste(
        (d) => ({
          ...d,
          taches: d.taches.map((x) => {
            if (x.id === tache.id) {
              const memeJour = jour === x.jour_planifie;
              return {
                ...x,
                jour_planifie: jour,
                rang_du_jour: jour ? rang : null,
                heure_debut: memeJour ? x.heure_debut : null,
                heure_fin: memeJour ? x.heure_fin : null,
              };
            }
            // Une seule tâche par place : l'ancienne occupante la cède.
            if (jour && rang && x.jour_planifie === jour && x.rang_du_jour === rang) return { ...x, rang_du_jour: null };
            return x;
          }),
        }),
        () => api.planifierTache(tache.id, jour, jour ? rang : null),
        (d, maj) => ({ ...d, taches: remplacer(d.taches, maj) }),
      ),
    [optimiste],
  );

  const definirIntention = useCallback(
    (intention: string) =>
      optimiste(
        (d) => ({ ...d, journee: { ...d.journee, intention: intention.trim() } }),
        () => api.definirIntention(refJour.current, intention),
        (d, j) => ({ ...d, journee: j }),
      ),
    [optimiste],
  );

  const marquerRituel = useCallback(
    (moment: "matin" | "soir") =>
      optimiste(
        (d) => ({ ...d, journee: { ...d.journee, [moment === "matin" ? "matin_fait_le" : "soir_fait_le"]: new Date().toISOString() } }),
        () => api.marquerRituel(refJour.current, moment),
        (d, j) => ({ ...d, journee: j }),
      ),
    [optimiste],
  );

  const cocherHabitude = useCallback(
    (h: Habitude, date: string) => {
      const faite = !h.validations.includes(date);
      return optimiste(
        (d) => ({
          ...d,
          habitudes: d.habitudes.map((x) =>
            x.id === h.id
              ? { ...x, validations: faite ? [...x.validations, date].sort() : x.validations.filter((v) => v !== date) }
              : x,
          ),
        }),
        () => api.cocherHabitude(h.id, date, faite),
        undefined,
        ["habitudes"], // séries et taux recalculés côté Rust
      );
    },
    [optimiste],
  );

  const ajouterEtape = useCallback(
    (objectifId: number, titre: string) =>
      optimiste(
        (d) => d,
        () => api.ajouterEtape(objectifId, titre),
        (d, etape) => ({
          ...d,
          objectifs: d.objectifs.map((o) => (o.id === objectifId ? { ...o, etapes: [...o.etapes, etape] } : o)),
        }),
        ["objectifs"],
      ),
    [optimiste],
  );

  const modifierEtape = useCallback(
    (etape: Etape, titre: string, faite: boolean) =>
      optimiste(
        (d) => ({
          ...d,
          objectifs: d.objectifs.map((o) =>
            o.id === etape.objectif_id
              ? { ...o, etapes: o.etapes.map((e) => (e.id === etape.id ? { ...e, titre, faite } : e)) }
              : o,
          ),
        }),
        () => api.modifierEtape(etape.id, titre, faite),
        undefined,
        ["objectifs"], // la progression dépend des étapes
      ),
    [optimiste],
  );

  const tacheEnregistree = useCallback(
    (t: Tache) => {
      setDonnees((d) => ({ ...d, taches: remplacer(d.taches, t) }));
      recharger(["objectifs"]);
    },
    [recharger],
  );

  const evenementEnregistre = useCallback((e: Evenement) => {
    setDonnees((d) => ({ ...d, evenements: remplacer(d.evenements, e) }));
  }, []);

  // ----- Suppressions avec Annuler -----

  const supprimer = useCallback((type: TypeElement, id: number, titre: string) => {
    const cle = `${type}:${id}`;
    setSuppressions((l) => (l.some((s) => s.cle === cle) ? l : [...l, { cle, type, id, titre }]));
  }, []);

  const annulerSuppression = useCallback((cle: string) => {
    setSuppressions((l) => l.filter((s) => s.cle !== cle));
  }, []);

  const abandonnerSuppressions = useCallback(() => setSuppressions([]), []);

  const confirmerSuppression = useCallback(
    async (cle: string) => {
      const s = suppressionsRef.current.find((x) => x.cle === cle);
      if (!s) return;
      try {
        await SUPPRIMER[s.type](s.id);
        await recharger(DEPENDANCES[s.type]);
      } catch (e) {
        notifier(messageErreur(e), "erreur");
      }
      setSuppressions((l) => l.filter((x) => x.cle !== cle));
    },
    [messageErreur, notifier, recharger],
  );
  const suppressionsRef = useRef(suppressions);
  suppressionsRef.current = suppressions;

  // Les éléments en attente de suppression sont masqués partout.
  const visibles = useMemo<Donnees>(() => {
    if (suppressions.length === 0) return donnees;
    const masque = new Set(suppressions.map((s) => s.cle));
    const garde = (type: TypeElement) => (x: { id: number }) => !masque.has(`${type}:${x.id}`);
    return {
      ...donnees,
      taches: donnees.taches.filter(garde("tache")),
      evenements: donnees.evenements.filter(garde("evenement")),
      habitudes: donnees.habitudes.filter(garde("habitude")),
      objectifs: donnees.objectifs
        .filter(garde("objectif"))
        .map((o) => ({ ...o, etapes: o.etapes.filter(garde("etape")) })),
    };
  }, [donnees, suppressions]);

  const valeur = useMemo<ValeurMagasin>(
    () => ({
      ...visibles,
      jour,
      charge,
      recharger,
      deplacerTache,
      planifierTache,
      definirIntention,
      marquerRituel,
      cocherHabitude,
      ajouterEtape,
      modifierEtape,
      tacheEnregistree,
      evenementEnregistre,
      supprimer,
      suppressions,
      annulerSuppression,
      abandonnerSuppressions,
      confirmerSuppression,
      delaiAnnuler: DELAI_ANNULER_MS,
      annonces,
      annoncer,
      retirerAnnonce,
    }),
    [
      visibles,
      jour,
      charge,
      recharger,
      deplacerTache,
      planifierTache,
      definirIntention,
      marquerRituel,
      cocherHabitude,
      ajouterEtape,
      modifierEtape,
      tacheEnregistree,
      evenementEnregistre,
      supprimer,
      suppressions,
      annulerSuppression,
      abandonnerSuppressions,
      confirmerSuppression,
      annonces,
      annoncer,
      retirerAnnonce,
    ],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useDonnees(): ValeurMagasin {
  const v = useContext(Contexte);
  if (!v) throw new Error("useDonnees doit être utilisé dans FournisseurDonnees");
  return v;
}
