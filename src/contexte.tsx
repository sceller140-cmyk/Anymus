// Contexte global : paramètres enregistrés, langue (textes FR/EN), couleur d'accent
// et petits messages de confirmation ou d'erreur affichés en bas de l'écran.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type Accent, type Langue, type Parametres } from "./lib/api";
import fr, { type Textes } from "./i18n/fr";
import en from "./i18n/en";

const TEXTES: Record<Langue, Textes> = { fr, en };

export const COULEURS_ACCENT: Record<Accent, string> = {
  or: "#c9a24a",
  violet: "#9b7be0",
  cyan: "#3fb8c4",
  bleu: "#5b8def",
  rouge: "#d9605a",
  vert: "#5aae7a",
};

interface Notification {
  id: number;
  texte: string;
  type: "succes" | "erreur";
}

interface ValeurContexte {
  t: Textes;
  langue: Langue;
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

  const langue: Langue = parametres.langue === "en" ? "en" : "fr";
  const t = TEXTES[langue];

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

  // Applique la couleur d'accent et la langue du document.
  useEffect(() => {
    const accent = (parametres.accent as Accent) in COULEURS_ACCENT ? (parametres.accent as Accent) : "or";
    document.documentElement.style.setProperty("--accent", COULEURS_ACCENT[accent]);
    document.documentElement.lang = langue;
  }, [parametres.accent, langue]);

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
      langue,
      parametres,
      pret,
      definirParametre,
      rechargerParametres,
      messageErreur,
      notifier,
      notifications,
    }),
    [t, langue, parametres, pret, definirParametre, rechargerParametres, messageErreur, notifier, notifications],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useApp(): ValeurContexte {
  const v = useContext(Contexte);
  if (!v) throw new Error("useApp doit être utilisé dans FournisseurApp");
  return v;
}
