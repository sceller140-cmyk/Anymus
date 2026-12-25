// Structure de l'application (V2.5) : rail de navigation + vue choisie.
// Jour (vue Jour), Semaine (planification de la semaine et grille du mois), Cap (caps, jalons et rituels).
// Bilan (étape 10) regarde la semaine en arrière. Focus est un calque ; Budget garde sa page « bientôt ».
import { useCallback, useEffect, useRef, useState } from "react";
import "./styles/variables.css";
import "./App.css";
import { FournisseurApp, useApp } from "./contexte";
import { FournisseurDonnees, useDonnees } from "./magasin";
import { FournisseurFocus } from "./focus";
import { CalqueFocus } from "./composants/CalqueFocus";
import { BarresAnnuler } from "./composants/BarresAnnuler";
import { Silhouettes } from "./composants/Silhouettes";
import { Rail } from "./composants/Rail";
import { Capture } from "./composants/Capture";
import { ECHELLE, HORIZON, MODULES_A_VENIR, type Vue } from "./navigation";
import { changerAvecZoom } from "./lib/transition";
import { Accueil } from "./pages/Accueil";
import { Semaine } from "./pages/Semaine";
import { Cap } from "./pages/Cap";
import { Bilan } from "./pages/Bilan";
import { Parametres } from "./pages/Parametres";
import { BientotDisponible } from "./pages/BientotDisponible";
import { BarreTitre } from "./composants/BarreTitre";
import { PremierLancement } from "./composants/PremierLancement";
import { LogoOrbite } from "./composants/LogoOrbite";
import { useFocus } from "./focus";
import { api } from "./lib/api";
import { listen } from "@tauri-apps/api/event";

interface Etat {
  vue: Vue;
}

/** Vrai si la frappe vise un champ de saisie (les touches 1, 2, 3 y gardent leur sens). */
function dansUnChamp(cible: EventTarget | null): boolean {
  const el = cible as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** Écran de lancement : l'anneau du logo se trace en 600 ms, puis la vue apparaît. */
function Lancement() {
  const [fini, setFini] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setFini(true), 900);
    return () => window.clearTimeout(id);
  }, []);
  if (fini) return null;
  return (
    <div className="lancement" aria-hidden="true">
      <LogoOrbite className="lancement-logo" dessin />
    </div>
  );
}

function Coquille() {
  const { pret, notifications, rechargerParametres } = useApp();
  const { charge, recharger } = useDonnees();
  const focus = useFocus();
  const refFocus = useRef(focus);
  refFocus.current = focus;
  // Premier lancement guidé : seulement sur une base neuve (la partie Rust le décide).
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    api.accueilEtat().then(setGuide).catch(() => {});
    // Mica sous Windows 11 : le fond de l'interface devient translucide (sinon il reste opaque).
    api
      .fenetreInfos()
      .then((i) => {
        if (i.mica) document.documentElement.dataset.mica = "1";
      })
      .catch(() => {});
  }, []);
  const [etat, setEtat] = useState<Etat>({ vue: "jour" });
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

  const naviguer = useCallback((v: Vue) => aller({ vue: v }), [aller]);
  // Capture Ctrl K : fermée (null), ou ouverte avec éventuellement un jour déjà choisi.
  const [capture, setCapture] = useState<{ jour?: string } | null>(null);

  // Zone de notification et raccourci global : « Capturer » et « Focus 25 min ».
  useEffect(() => {
    const fins: (() => void)[] = [];
    let vivant = true;
    const garder = (p: Promise<() => void>) =>
      p.then((f) => (vivant ? fins.push(f) : f())).catch(() => {});
    garder(listen("anymus://capture", () => setCapture((o) => o ?? {})));
    garder(
      listen<number>("anymus://focus", (e) => {
        const f = refFocus.current;
        if (f.session) f.ouvrir();
        else f.demarrer(null, e.payload || 25, 5);
      }),
    );
    return () => {
      vivant = false;
      fins.forEach((f) => f());
    };
  }, []);

  // Ctrl K : capture rapide (pas par-dessus une fenêtre déjà ouverte).
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (document.querySelector(".modale-fond, .focus-calque")) return;
      setCapture((o) => (o ? null : {}));
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  // Touches 1, 2, 3, 4 : Jour, Semaine, Cap, Bilan (hors champ de saisie et hors fenêtre ouverte).
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || dansUnChamp(e.target)) return;
      if (document.querySelector(".modale-fond, .capture-fond, .focus-calque")) return;
      const i = ["1", "2", "3", "4"].indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        aller({ vue: i === 3 ? "bilan" : ECHELLE[i] });
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [aller]);

  let vue;
  if (!pret || !charge) vue = <Silhouettes />;
  else switch (etat.vue) {
    case "semaine":
      vue = <Semaine onCapturer={(jour) => setCapture({ jour })} />;
      break;
    case "cap":
      vue = <Cap />;
      break;
    case "bilan":
      vue = <Bilan />;
      break;
    case "budget":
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
      <Lancement />
      <BarreTitre />
      {guide && (
        <PremierLancement
          onFini={() => {
            setGuide(false);
            rechargerParametres();
            recharger();
          }}
        />
      )}
      <Rail vue={etat.vue} onChoisir={(v) => aller({ vue: v })} onCapture={() => setCapture({})} />
      <main className="contenu" ref={contenu}>
        {vue}
      </main>
      <Capture
        ouverte={!!capture && pret && charge}
        jourInitial={capture?.jour}
        onFermer={() => setCapture(null)}
        onAller={aller}
      />
      <CalqueFocus />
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
        <FournisseurFocus>
          <Coquille />
        </FournisseurFocus>
      </FournisseurDonnees>
    </FournisseurApp>
  );
}
