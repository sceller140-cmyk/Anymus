// Structure de l'application (V2.5) : rail de navigation + vue choisie.
// Jour = Accueil ; Semaine = Tâches et Agenda ; Cap = Objectifs et Habitudes (regroupement
// temporaire, les vues seront refaites aux étapes 5, 7 et 8 de la refonte).
import { useCallback, useEffect, useRef, useState } from "react";
import "./styles/variables.css";
import "./App.css";
import { FournisseurApp, useApp } from "./contexte";
import { FournisseurDonnees, useDonnees } from "./magasin";
import { BarresAnnuler } from "./composants/BarresAnnuler";
import { Silhouettes } from "./composants/Silhouettes";
import { Rail } from "./composants/Rail";
import { Capture } from "./composants/Capture";
import { Onglets } from "./composants/Onglets";
import {
  ECHELLE,
  HORIZON,
  MODULES_A_VENIR,
  destination,
  type OngletCap,
  type OngletSemaine,
  type Page,
  type Vue,
} from "./navigation";
import { changerAvecZoom } from "./lib/transition";
import { Accueil } from "./pages/Accueil";
import { Taches } from "./pages/Taches";
import { Agenda } from "./pages/Agenda";
import { Objectifs } from "./pages/Objectifs";
import { Habitudes } from "./pages/Habitudes";
import { Parametres } from "./pages/Parametres";
import { BientotDisponible } from "./pages/BientotDisponible";

interface Etat {
  vue: Vue;
  semaine: OngletSemaine;
  cap: OngletCap;
}

/** Vrai si la frappe vise un champ de saisie (les touches 1, 2, 3 y gardent leur sens). */
function dansUnChamp(cible: EventTarget | null): boolean {
  const el = cible as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

function Coquille() {
  const { pret, t, notifications } = useApp();
  const { charge } = useDonnees();
  const [etat, setEtat] = useState<Etat>({ vue: "jour", semaine: "taches", cap: "objectifs" });
  const contenu = useRef<HTMLElement>(null);
  const vueActuelle = useRef(etat.vue);
  vueActuelle.current = etat.vue;

  const aller = useCallback((vers: Partial<Etat> & { vue: Vue }) => {
    const depuis = vueActuelle.current;
    const sens = vers.vue === depuis ? null : HORIZON[vers.vue] > HORIZON[depuis] ? "large" : "proche";
    changerAvecZoom(sens, () => {
      setEtat((e) => ({ ...e, ...vers }));
      if (sens) contenu.current?.scrollTo({ top: 0 });
    });
  }, []);

  const naviguer = useCallback((p: Page) => aller(destination(p)), [aller]);
  const [capture, setCapture] = useState(false);

  // Ctrl K : capture rapide (pas par-dessus une fenêtre déjà ouverte).
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (document.querySelector(".modale-fond")) return;
      setCapture((o) => !o);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  // Touches 1, 2, 3 : Jour, Semaine, Cap (hors champ de saisie et hors fenêtre ouverte).
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || dansUnChamp(e.target)) return;
      if (document.querySelector(".modale-fond, .capture-fond")) return;
      const i = ["1", "2", "3"].indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        aller({ vue: ECHELLE[i] });
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [aller]);

  const n = t.navigation;
  let vue;
  if (!pret || !charge) vue = <Silhouettes />;
  else switch (etat.vue) {
    case "semaine":
      vue = (
        <>
          <Onglets
            libelle={n.vues.semaine}
            onglets={[
              { id: "taches", nom: t.nav.taches },
              { id: "agenda", nom: t.nav.agenda },
            ]}
            actif={etat.semaine}
            onChoisir={(o) => setEtat((e) => ({ ...e, semaine: o }))}
          />
          {etat.semaine === "taches" ? <Taches /> : <Agenda />}
        </>
      );
      break;
    case "cap":
      vue = (
        <>
          <Onglets
            libelle={n.vues.cap}
            onglets={[
              { id: "objectifs", nom: t.nav.objectifs },
              { id: "habitudes", nom: t.nav.habitudes },
            ]}
            actif={etat.cap}
            onChoisir={(o) => setEtat((e) => ({ ...e, cap: o }))}
          />
          {etat.cap === "objectifs" ? <Objectifs /> : <Habitudes />}
        </>
      );
      break;
    case "focus":
    case "budget":
    case "statistiques":
      vue = <BientotDisponible page={etat.vue} version={MODULES_A_VENIR[etat.vue]} />;
      break;
    case "parametres":
      vue = <Parametres />;
      break;
    default:
      vue = <Accueil onNaviguer={naviguer} />;
  }

  return (
    <div className="app">
      <Rail vue={etat.vue} onChoisir={(v) => aller({ vue: v })} onCapture={() => setCapture(true)} />
      <main className="contenu" ref={contenu}>
        {vue}
      </main>
      <Capture ouverte={capture && pret && charge} onFermer={() => setCapture(false)} onAller={aller} />
      <BarresAnnuler />
      <div className="notifications" aria-live="polite">
        {notifications.map((x) => (
          <div key={x.id} className={`notification ${x.type}`}>
            {x.texte}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <FournisseurApp>
      <FournisseurDonnees>
        <Coquille />
      </FournisseurDonnees>
    </FournisseurApp>
  );
}
