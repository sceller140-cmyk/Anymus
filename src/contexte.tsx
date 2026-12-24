// Contexte global : paramètres enregistrés, textes de l'interface (français), couleur d'accent
// et petits messages de confirmation ou d'erreur affichés en bas de l'écran.
import { reglageAnimations } from "./lib/mouvement";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type Accent, type Parametres } from "./lib/api";
import fr, { type Textes } from "./i18n/fr";

/** Les quatre accents (V2.5) : valeur normale, claire et foncée. */
export const COULEURS_ACCENT: Record<Accent, { normal: string; clair: string; fonce: string }> = {
  or: { normal: "#d6b46e", clair: "#ecd59f", fonce: "#b8913f" },
  platine: { normal: "#c9cdd3", clair: "#e6e8ec", fonce: "#9ea3ab" },
  jade: { normal: "#7fc4a6", clair: "#b2e0cb", fonce: "#5a9c80" },
  indigo: { normal: "#8f98e8", clair: "#bfc5f5", fonce: "#6b74c8" },
};

/** Anciens accents (V1/V2) convertis, au cas où une valeur aurait échappé à la migration. */
const ANCIENS_ACCENTS: Record<string, Accent> = { rouge: "or", violet: "indigo", bleu: "indigo", cyan: "indigo", vert: "jade" };

export function accentValide(valeur: string | undefined): Accent {
  if (valeur && valeur in COULEURS_ACCENT) return valeur as Accent;
  return (valeur && ANCIENS_ACCENTS[valeur]) || "or";
}

interface Notification {
  id: number;
  texte: string;
  type: "succes" | "erreur";
}

interface ValeurContexte {
  t: Textes;
  parametres: Parametres;
  pret: boolean;
  definirParametre: (cle: string, valeur: string) => Promise<boolean>;
  rechargerParametres: () => Promise<void>;
  /** Traduit une erreur renvoyée par la partie Rust (code court) en message lisible. */
  messageErreur: (e: unknown) => string;
  notifier: (texte: string, type?: "succes" | "erreur") => void;
  notifications: Notification[];
}

const Contexte = createContext<ValeurContexte | null>(null);

export function FournisseurApp({ children }: { children: ReactNode }) {
  const [parametres, setParametres] = useState<Parametres>({});
  const [pret, setPret] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const compteur = useRef(0);

  // Interface en français seulement (V2.5) : une ancienne préférence « en » est ignorée.
  const t = fr;

  const notifier = useCallback((texte: string, type: "succes" | "erreur" = "succes") => {
    const id = ++compteur.current;
    setNotifications((l) => [...l, { id, texte, type }]);
    setTimeout(() => setNotifications((l) => l.filter((n) => n.id !== id)), type === "erreur" ? 6000 : 3000);
  }, []);

  const messageErreur = useCallback(
    (e: unknown) => {
      const brut = String(e);
      const code = brut.split(":")[0].trim();
      return t.erreurs[code] ?? `${t.commun.erreurInattendue} : ${brut}`;
    },
    [t],
  );

  const rechargerParametres = useCallback(async () => {
    try {
      setParametres(await api.parametres());
    } catch (e) {
      notifier(String(e), "erreur");
    } finally {
      setPret(true);
    }
  }, [notifier]);

  useEffect(() => {
    rechargerParametres();
  }, [rechargerParametres]);

  // Applique la couleur d'accent.
  useEffect(() => {
    const c = COULEURS_ACCENT[accentValide(parametres.accent)];
    const style = document.documentElement.style;
    style.setProperty("--accent", c.normal);
    style.setProperty("--accent-clair", c.clair);
    style.setProperty("--accent-fonce", c.fonce);
  }, [parametres.accent]);

  // Applique le réglage « Animations » (lu par le CSS et par src/lib/mouvement.ts).
  useEffect(() => {
    document.documentElement.dataset.animations = reglageAnimations(parametres.animations);
  }, [parametres.animations]);

  const definirParametre = useCallback(
    async (cle: string, valeur: string) => {
      try {
        await api.definirParametre(cle, valeur);
        setParametres((p) => ({ ...p, [cle]: valeur.trim() }));
        if (cle === "objectif_long_terme") setParametres((p) => ({ ...p, objectif_long_terme_demo: "0" }));
        return true;
      } catch (e) {
        notifier(messageErreur(e), "erreur");
        return false;
      }
    },
    [messageErreur, notifier],
  );

  const valeur = useMemo(
    () => ({
      t,
      parametres,
      pret,
      definirParametre,
      rechargerParametres,
      messageErreur,
      notifier,
      notifications,
    }),
    [t, parametres, pret, definirParametre, rechargerParametres, messageErreur, notifier, notifications],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useApp(): ValeurContexte {
  const v = useContext(Contexte);
  if (!v) throw new Error("useApp doit être utilisé dans FournisseurApp");
  return v;
}
