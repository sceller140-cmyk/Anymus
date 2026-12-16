// Navigation latérale fixe.
import { useApp } from "../contexte";
import { Icone } from "./Icone";
import { LogoOrbite } from "./LogoOrbite";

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

export const PAGES_PRINCIPALES: Page[] = [
  "accueil",
  "taches",
  "agenda",
  "objectifs",
  "habitudes",
  "focus",
  "budget",
  "statistiques",
];

/** Modules pas encore disponibles et version prévue. */
export const PAGES_A_VENIR: Partial<Record<Page, string>> = {
  focus: "V3",
  budget: "V4",
  statistiques: "V5",
};

export function BarreLaterale({ page, onChoisir }: { page: Page; onChoisir: (p: Page) => void }) {
  const { t } = useApp();

  const lien = (p: Page) => (
    <button
      key={p}
      className={`nav-lien${page === p ? " actif" : ""}${PAGES_A_VENIR[p] ? " a-venir" : ""}`}
      onClick={() => onChoisir(p)}
      aria-current={page === p ? "page" : undefined}
    >
      <Icone nom={p} />
      <span>{t.nav[p]}</span>
      {PAGES_A_VENIR[p] && <small className="nav-version">{PAGES_A_VENIR[p]}</small>}
    </button>
  );

  return (
    <nav className="barre-laterale">
      <div className="marque">
        <LogoOrbite className="marque-anneau" />
        <span className="marque-nom">Anymus</span>
      </div>
      <div className="nav-liste">{PAGES_PRINCIPALES.map(lien)}</div>
      <div className="nav-bas">{lien("parametres")}</div>
    </nav>
  );
}
