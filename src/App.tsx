import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";

// Fuseau horaire de référence d'Anymus (UTC+1, sans heure d'été).
const FUSEAU = "Africa/Douala";

function formaterDate(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    timeZone: FUSEAU,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formaterHeure(d: Date): string {
  return d.toLocaleTimeString("fr-FR", {
    timeZone: FUSEAU,
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Écran du socle (étape 0) : vérifie que la fenêtre, React et Rust fonctionnent.
// Les vrais modules arrivent à partir de la V1.
function App() {
  const [maintenant, setMaintenant] = useState(() => new Date());
  const [version, setVersion] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setMaintenant(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    invoke<string>("app_version")
      .then(setVersion)
      .catch((e) => setErreur(String(e)));
  }, []);

  return (
    <main className="socle">
      <p className="date">{formaterDate(maintenant)}</p>
      <p className="heure">{formaterHeure(maintenant)}</p>
      <h1>Anymus</h1>
      <p className="sous-titre">Ton centre de pilotage personnel.</p>
      <p className="etat">
        {erreur
          ? `Liaison avec Rust impossible : ${erreur}`
          : version
            ? `Socle prêt · version ${version}`
            : "Démarrage…"}
      </p>
    </main>
  );
}

export default App;
