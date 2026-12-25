// Premier lancement guidé (V2.5, étape 11), seulement sur une base neuve : le prénom, un premier cap,
// trois rituels (suggestions ou écrits soi-même). Un lien discret garde les données d'exemple.
import { useState } from "react";
import { useApp } from "../contexte";
import { api } from "../lib/api";
import { LogoOrbite } from "./LogoOrbite";

/** Mêmes suggestions que src-tauri/src/accueil.rs (leurs objectifs et fréquences y sont définis). */
export const SUGGESTIONS_RITUELS = ["Lecture", "Sport", "Code", "Sommeil régulier", "Réseaux sociaux limités", "Activité perso"];

export function PremierLancement({ onFini }: { onFini: () => void }) {
  const { t, messageErreur, notifier } = useApp();
  const g = t.accueilGuide;
  const [ecran, setEcran] = useState(1);
  const [prenom, setPrenom] = useState("");
  const [cap, setCap] = useState("");
  const [rituels, setRituels] = useState<string[]>([]);
  const [autres, setAutres] = useState<string[]>([]);
  const [autre, setAutre] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const basculer = (nom: string) =>
    setRituels((r) => (r.includes(nom) ? r.filter((x) => x !== nom) : r.length < 3 ? [...r, nom] : r));

  function ajouterAutre() {
    const nom = autre.trim();
    if (!nom || rituels.length >= 3) return;
    if (!SUGGESTIONS_RITUELS.includes(nom) && !autres.includes(nom)) setAutres((a) => [...a, nom]);
    if (!rituels.includes(nom)) setRituels((r) => [...r, nom]);
    setAutre("");
  }

  async function finir(exemples: boolean) {
    setEnvoi(true);
    try {
      if (exemples) await api.accueilExemples();
      else await api.accueilTerminer(prenom.trim(), cap.trim(), rituels);
      onFini();
    } catch (e) {
      notifier(messageErreur(e), "erreur");
      setEnvoi(false);
    }
  }

  const choix = [...SUGGESTIONS_RITUELS, ...autres];

  return (
    <div className="guide" role="dialog" aria-modal="true" aria-label={g.bienvenue}>
      <div className="guide-carte" key={ecran}>
        <LogoOrbite className="guide-logo" />
        <p className="guide-etape intitule">{g.etape(ecran)}</p>

        {ecran === 1 && (
          <>
            <h1>{g.bienvenue}</h1>
            <label className="guide-question" htmlFor="guide-prenom">
              {g.prenomQuestion}
            </label>
            <input
              id="guide-prenom"
              autoFocus
              value={prenom}
              maxLength={60}
              placeholder={g.prenom}
              onChange={(e) => setPrenom(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setEcran(2)}
            />
            <p className="texte-doux petit">{g.prenomAide}</p>
          </>
        )}

        {ecran === 2 && (
          <>
            <h1>{g.capTitre}</h1>
            <label className="guide-question" htmlFor="guide-cap">
              {g.capQuestion}
            </label>
            <input
              id="guide-cap"
              autoFocus
              value={cap}
              maxLength={200}
              placeholder={g.capExemple}
              onChange={(e) => setCap(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setEcran(3)}
            />
            <p className="texte-doux petit">{g.capAide}</p>
          </>
        )}

        {ecran === 3 && (
          <>
            <h1>{g.rituelsTitre}</h1>
            <p className="guide-question">{g.rituelsQuestion}</p>
            <p className="texte-doux petit">{g.rituelsAide(rituels.length)}</p>
            <div className="guide-puces">
              {choix.map((nom) => {
                const pris = rituels.includes(nom);
                return (
                  <button
                    key={nom}
                    type="button"
                    className={`guide-puce${pris ? " choisie" : ""}`}
                    aria-pressed={pris}
                    disabled={!pris && rituels.length >= 3}
                    onClick={() => basculer(nom)}
                  >
                    {nom}
                  </button>
                );
              })}
            </div>
            <div className="guide-autre">
              <input
                value={autre}
                maxLength={200}
                placeholder={g.rituelAutre}
                disabled={rituels.length >= 3}
                onChange={(e) => setAutre(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && ajouterAutre()}
              />
              <button className="bouton" onClick={ajouterAutre} disabled={!autre.trim() || rituels.length >= 3}>
                {g.ajouter}
              </button>
            </div>
          </>
        )}

        <footer className="guide-pied">
          {ecran > 1 ? (
            <button className="bouton" onClick={() => setEcran(ecran - 1)}>
              {g.precedent}
            </button>
          ) : (
            <span />
          )}
          {ecran < 3 ? (
            <button className="bouton bouton-principal" onClick={() => setEcran(ecran + 1)}>
              {g.suivant}
            </button>
          ) : (
            <button className="bouton bouton-principal" onClick={() => finir(false)} disabled={envoi}>
              {g.commencer}
            </button>
          )}
        </footer>
      </div>
      <button className="guide-exemples" onClick={() => finir(true)} disabled={envoi} title={g.exemplesAide}>
        {g.exemples}
      </button>
    </div>
  );
}
