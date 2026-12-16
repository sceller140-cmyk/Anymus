// Formulaire de création / modification d'une habitude (dans une modale).
import { useState, type FormEvent } from "react";
import { useApp } from "../contexte";
import { api, type Habitude, type SaisieHabitude } from "../lib/api";
import { Modale } from "./Modale";

interface Props {
  habitude?: Habitude; // absente = nouvelle habitude
  onFermer: () => void;
  onEnregistre: () => void;
}

export function FormulaireHabitude({ habitude, onFermer, onEnregistre }: Props) {
  const { t, messageErreur } = useApp();
  const [saisie, setSaisie] = useState<SaisieHabitude>(() => ({
    nom: habitude?.nom ?? "",
    objectif: habitude?.objectif ?? "",
    jours_par_semaine: habitude?.jours_par_semaine ?? 7,
  }));
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!saisie.nom.trim()) {
      setErreur(t.formulaire.titreObligatoire);
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      if (habitude) await api.modifierHabitude(habitude.id, saisie);
      else await api.creerHabitude(saisie);
      onEnregistre();
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  const c = t.habitudes.champs;
  return (
    <Modale titre={habitude ? t.habitudes.modifierHabitude : t.habitudes.nouvelle} onFermer={onFermer} largeur={480}>
      <form onSubmit={soumettre} noValidate>
        <div className="modale-corps formulaire">
          <label className="champ">
            <span>{c.nom}</span>
            <input
              autoFocus
              value={saisie.nom}
              maxLength={200}
              onChange={(e) => setSaisie((s) => ({ ...s, nom: e.target.value }))}
              aria-invalid={!!erreur && !saisie.nom.trim()}
            />
          </label>
          <label className="champ">
            <span>
              {c.objectif} <em>({t.commun.facultatif})</em>
            </span>
            <input
              value={saisie.objectif}
              maxLength={200}
              onChange={(e) => setSaisie((s) => ({ ...s, objectif: e.target.value }))}
            />
          </label>
          <label className="champ">
            <span>{c.frequence}</span>
            <select
              value={saisie.jours_par_semaine}
              onChange={(e) => setSaisie((s) => ({ ...s, jours_par_semaine: Number(e.target.value) }))}
            >
              {[7, 6, 5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {t.habitudes.frequence(n)}
                </option>
              ))}
            </select>
          </label>
          {erreur && (
            <p className="message-erreur" role="alert">
              {erreur}
            </p>
          )}
        </div>
        <footer className="modale-pied">
          <button type="button" className="bouton" onClick={onFermer}>
            {t.commun.annuler}
          </button>
          <button type="submit" className="bouton bouton-principal" disabled={envoi}>
            {t.commun.enregistrer}
          </button>
        </footer>
      </form>
    </Modale>
  );
}
