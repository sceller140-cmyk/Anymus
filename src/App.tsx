// Structure de l'application : barre latérale fixe + page choisie.
import { useState } from "react";
import "./styles/variables.css";
import "./App.css";
import { FournisseurApp, useApp } from "./contexte";
import { BarreLaterale, PAGES_A_VENIR, type Page } from "./composants/BarreLaterale";
import { Accueil } from "./pages/Accueil";
import { Taches } from "./pages/Taches";
import { Agenda } from "./pages/Agenda";
import { Objectifs } from "./pages/Objectifs";
import { Habitudes } from "./pages/Habitudes";
import { Parametres } from "./pages/Parametres";
import { BientotDisponible } from "./pages/BientotDisponible";

function Coquille() {
  const { pret, t, notifications } = useApp();
  const [page, setPage] = useState<Page>("accueil");

  if (!pret) return <p className="vide">{t.commun.chargement}</p>;

  const version = PAGES_A_VENIR[page];
  let contenu;
  if (version) contenu = <BientotDisponible page={page} version={version} />;
  else if (page === "taches") contenu = <Taches />;
  else if (page === "agenda") contenu = <Agenda />;
  else if (page === "objectifs") contenu = <Objectifs />;
  else if (page === "habitudes") contenu = <Habitudes />;
  else if (page === "parametres") contenu = <Parametres />;
  else contenu = <Accueil onNaviguer={setPage} />;

  return (
    <div className="app">
      <BarreLaterale page={page} onChoisir={setPage} />
      <main className="contenu" key={page}>
        {contenu}
      </main>
      <div className="notifications" aria-live="polite">
        {notifications.map((n) => (
          <div key={n.id} className={`notification ${n.type}`}>
            {n.texte}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <FournisseurApp>
      <Coquille />
    </FournisseurApp>
  );
}
