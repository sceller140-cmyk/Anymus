// Rail de navigation (V2.5) : l'anneau Orbite en haut, l'échelle Jour → Semaine → Cap, puis Bilan
// sous un trait (il regarde en arrière), Focus (qui ouvre son calque), Budget « bientôt », et le rond
// des Réglages en bas.
import { useApp } from "../contexte";
import { ECHELLE, MODULES_A_VENIR, type ModuleAVenir, type Vue } from "../navigation";
import { Icone } from "./Icone";
import { LogoOrbite } from "./LogoOrbite";
import { useFocus } from "../focus";

export function Rail({ vue, onChoisir, onCapture }: { vue: Vue; onChoisir: (v: Vue) => void; onCapture: () => void }) {
  const { t, parametres } = useApp();
  const n = t.navigation;
  const rang = ECHELLE.indexOf(vue as (typeof ECHELLE)[number]);
  const initiale = (parametres.prenom ?? "").trim().charAt(0).toUpperCase();
  const focus = useFocus();

  return (
    <nav className="rail" aria-label={n.rail}>
      <div className="rail-logo" title="Anymus">
        <LogoOrbite className="rail-anneau" />
      </div>

      <ol className="echelle" style={{ ["--rang" as string]: Math.max(rang, 0) }}>
        <span className={`echelle-curseur${rang < 0 ? " cache" : ""}`} aria-hidden="true" />
        {ECHELLE.map((v, i) => (
          <li key={v}>
            <button
              className={`echelle-vue${vue === v ? " actif" : ""}`}
              onClick={() => onChoisir(v)}
              aria-current={vue === v ? "page" : undefined}
              aria-label={n.vueAvecTouche(n.vues[v], i + 1)}
              title={n.vueAvecTouche(n.vues[v], i + 1)}
            >
              <span className="echelle-pastille" aria-hidden="true" />
              <span className="echelle-libelle">{n.vues[v]}</span>
            </button>
          </li>
        ))}
      </ol>

      <span className="rail-trait" aria-hidden="true" />

      <button
        className={`echelle-vue vue-bilan${vue === "bilan" ? " actif" : ""}`}
        onClick={() => onChoisir("bilan")}
        aria-current={vue === "bilan" ? "page" : undefined}
        aria-label={n.vueAvecTouche(n.vues.bilan, 4)}
        title={n.vueAvecTouche(n.vues.bilan, 4)}
      >
        <span className="echelle-pastille" aria-hidden="true" />
        <span className="echelle-libelle">{n.vues.bilan}</span>
      </button>

      <span className="rail-trait" aria-hidden="true" />

      <ul className="rail-modules">
        <li>
          <button
            className={`rail-module${focus.calque === "ouvert" ? " actif" : ""}`}
            onClick={() => focus.ouvrir()}
            aria-label={t.focus.ouvrir}
            title={t.focus.ouvrir}
          >
            <Icone nom="focus" taille={17} />
            <span className="rail-module-libelle">{t.nav.focus}</span>
          </button>
        </li>
        {(Object.keys(MODULES_A_VENIR) as ModuleAVenir[]).map((m) => (
          <li key={m}>
            <button
              className={`rail-module${vue === m ? " actif" : ""}`}
              onClick={() => onChoisir(m)}
              aria-current={vue === m ? "page" : undefined}
              aria-label={n.moduleAVenir(t.nav[m], MODULES_A_VENIR[m])}
              title={n.moduleAVenir(t.nav[m], MODULES_A_VENIR[m])}
            >
              <Icone nom={m} taille={17} />
              <span className="rail-module-libelle">{t.nav[m]}</span>
            </button>
          </li>
        ))}
      </ul>

      <button className="rail-loupe" onClick={onCapture} aria-label={t.capture.ouvrir} title={t.capture.ouvrir}>
        <Icone nom="loupe" taille={17} />
      </button>

      <button
        className={`rail-reglages${vue === "parametres" ? " actif" : ""}`}
        onClick={() => onChoisir("parametres")}
        aria-current={vue === "parametres" ? "page" : undefined}
        aria-label={t.nav.parametres}
        title={t.nav.parametres}
      >
        {initiale ? <span aria-hidden="true">{initiale}</span> : <Icone nom="parametres" taille={17} />}
      </button>
    </nav>
  );
}
