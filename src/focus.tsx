// Focus (V2.5, étape 9) : la session en cours, les totaux de temps et l'état du calque.
// La session en cours est relue au démarrage : si l'app s'est fermée pendant un Focus, il reprend.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useApp } from "./contexte";
import { useDonnees } from "./magasin";
import { api, type SessionFocus, type TotauxFocus } from "./lib/api";

export type EtatCalque = "ferme" | "ouvert" | "reduit";

/** Ce qui s'affiche quand aucune session ne tourne : choix, fin de session, ou pause entre deux sessions. */
export type Ecran =
  | { type: "choix"; tacheId: number | null }
  | { type: "fin"; session: SessionFocus }
  | { type: "pause"; finMs: number; tacheId: number | null; duree: number; pauseMin: number };

interface ValeurFocus {
  session: SessionFocus | null;
  totaux: TotauxFocus;
  calque: EtatCalque;
  ecran: Ecran;
  /** Ouvre le calque : sur la session en cours, sinon sur le choix (tâche proposée). */
  ouvrir: (tacheId?: number | null) => void;
  /** Lance tout de suite une session (Ctrl K, « Encore une session »). */
  demarrer: (tacheId: number | null, duree: number, pauseMin: number) => Promise<void>;
  pause: () => Promise<void>;
  reprendre: () => Promise<void>;
  interruption: (note: string) => Promise<void>;
  terminer: (resultat: "terminee" | "arretee") => Promise<void>;
  commencerPause: (minutes: number) => void;
  reduire: () => void;
  fermer: () => void;
  minutesTache: (id: number) => number;
  minutesCap: (id: number) => number;
}

const Contexte = createContext<ValeurFocus | null>(null);
const VIDES: TotauxFocus = { par_tache: {}, par_cap: {}, jour_min: 0 };

export function FournisseurFocus({ children }: { children: ReactNode }) {
  const { messageErreur, notifier } = useApp();
  const { jour, charge } = useDonnees();
  const [session, setSession] = useState<SessionFocus | null>(null);
  const [totaux, setTotaux] = useState<TotauxFocus>(VIDES);
  const [calque, setCalque] = useState<EtatCalque>("ferme");
  const [ecran, setEcran] = useState<Ecran>({ type: "choix", tacheId: null });
  const refSession = useRef(session);
  refSession.current = session;

  const erreur = useCallback((e: unknown) => notifier(messageErreur(e), "erreur"), [messageErreur, notifier]);
  const relireTotaux = useCallback(() => api.focusTotaux(jour).then(setTotaux).catch(erreur), [jour, erreur]);

  // Au démarrage : une session restée ouverte reprend, réduite en pastille.
  useEffect(() => {
    if (!charge) return;
    api
      .focusEnCours()
      .then((s) => {
        if (s) {
          setSession(s);
          setCalque("reduit");
        }
      })
      .catch(erreur);
  }, [charge, erreur]);
  useEffect(() => {
    if (charge) relireTotaux();
  }, [charge, relireTotaux]);

  const ouvrir = useCallback((tacheId: number | null = null) => {
    if (!refSession.current) setEcran((e) => (e.type === "pause" ? e : { type: "choix", tacheId }));
    setCalque("ouvert");
  }, []);

  const demarrer = useCallback(
    async (tacheId: number | null, duree: number, pauseMin: number) => {
      try {
        const s = await api.focusDemarrer(tacheId, duree, pauseMin);
        setSession(s);
        setCalque("ouvert");
      } catch (e) {
        erreur(e);
      }
    },
    [erreur],
  );

  const appel = useCallback(
    async (f: (id: number) => Promise<SessionFocus>) => {
      const s = refSession.current;
      if (!s) return;
      try {
        setSession(await f(s.id));
      } catch (e) {
        erreur(e);
      }
    },
    [erreur],
  );

  const terminer = useCallback(
    async (resultat: "terminee" | "arretee") => {
      const s = refSession.current;
      if (!s) return;
      try {
        const fini = await api.focusTerminer(s.id, resultat);
        setSession(null);
        setEcran({ type: "fin", session: fini });
        if (resultat === "arretee") setCalque("ferme");
        else setCalque("ouvert");
        relireTotaux();
      } catch (e) {
        erreur(e);
      }
    },
    [erreur, relireTotaux],
  );

  const commencerPause = useCallback((minutes: number) => {
    setEcran((e) => {
      const precedente = e.type === "fin" ? e.session : null;
      return {
        type: "pause",
        finMs: Date.now() + minutes * 60_000,
        tacheId: precedente?.tache_id ?? null,
        duree: precedente?.duree_prevue_min ?? 25,
        pauseMin: minutes,
      };
    });
    setCalque("ouvert");
  }, []);

  const valeur = useMemo<ValeurFocus>(
    () => ({
      session,
      totaux,
      calque,
      ecran,
      ouvrir,
      demarrer,
      pause: () => appel(api.focusPause),
      reprendre: () => appel(api.focusReprendre),
      interruption: (note: string) => appel((id) => api.focusInterruption(id, note)),
      terminer,
      commencerPause,
      reduire: () => setCalque((c) => (c === "ouvert" && refSession.current ? "reduit" : "ferme")),
      fermer: () => {
        setCalque(refSession.current ? "reduit" : "ferme");
        if (!refSession.current) setEcran({ type: "choix", tacheId: null });
      },
      minutesTache: (id: number) => totaux.par_tache[id] ?? 0,
      minutesCap: (id: number) => totaux.par_cap[id] ?? 0,
    }),
    [session, totaux, calque, ecran, ouvrir, demarrer, appel, terminer, commencerPause],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useFocus(): ValeurFocus {
  const v = useContext(Contexte);
  if (!v) throw new Error("useFocus doit être utilisé dans FournisseurFocus");
  return v;
}
