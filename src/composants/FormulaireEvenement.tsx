// Formulaire de création / modification d'un événement (dans une modale).
import { useState, type FormEvent } from "react";
import { useApp } from "../contexte";
import { api, type Evenement, type SaisieEvenement } from "../lib/api";
import { Modale } from "./Modale";

interface Props {
  evenement?: Evenement;
  dateInitiale: string;
  onFermer: () => void;
  onEnregistre: (e: Evenement) => void;
  onSupprimer?: (e: Evenement) => void;
}

export function FormulaireEvenement({ evenement, dateInitiale, onFermer, onEnregistre, onSupprimer }: Props) {
  const { t, messageErreur } = useApp();
  const [saisie, setSaisie] = useState<SaisieEvenement>(() => ({
    titre: evenement?.titre ?? "",
    description: evenement?.description ?? "",
    date: evenement?.date ?? dateInitiale,
    heure_debut: evenement?.heure_debut ?? null,
    heure_fin: evenement?.heure_fin ?? null,
  }));
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const maj = <K extends keyof SaisieEvenement>(cle: K, valeur: SaisieEvenement[K]) =>
    setSaisie((s) => ({ ...s, [cle]: valeur }));

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!saisie.titre.trim()) return setErreur(t.formulaire.titreObligatoire);
    if (!saisie.date) return setErreur(t.formulaire.dateObligatoire);
    if (saisie.heure_fin && !saisie.heure_debut) return setErreur(t.erreurs.fin_sans_debut);
    if (saisie.heure_debut && saisie.heure_fin && saisie.heure_fin <= saisie.heure_debut)
      return setErreur(t.erreurs.fin_avant_debut);
    setEnvoi(true);
    setErreur(null);
    try {
      const r = evenement ? await api.modifierEvenement(evenement.id, saisie) : await api.creerEvenement(saisie);
      onEnregistre(r);
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  const c = t.agenda.champs;
  return (
    <Modale titre={evenement ? t.agenda.modifierEvenement : t.agenda.nouvel} onFermer={onFermer}>
      <form onSubmit={soumettre} noValidate>
        <div className="modale-corps formulaire">
          <label className="champ">
            <span>{c.titre}</span>
            <input autoFocus value={saisie.titre} maxLength={200} onChange={(e) => maj("titre", e.target.value)} />
          </label>
          <div className="champs-ligne trois">
            <label className="champ">
              <span>{c.date}</span>
              <input type="date" value={saisie.date} onChange={(e) => maj("date", e.target.value)} />
            </label>
            <label className="champ">
              <span>
                {c.debut} <em>({t.commun.facultatif})</em>
              </span>
              <input
                type="time"
                value={saisie.heure_debut ?? ""}
                onChange={(e) => maj("heure_debut", e.target.value || null)}
              />
            </label>
            <label className="champ">
              <span>
                {c.fin} <em>({t.commun.facultatif})</em>
              </span>
              <input
                type="time"
                value={saisie.heure_fin ?? ""}
                onChange={(e) => maj("heure_fin", e.target.value || null)}
              />
            </label>
          </div>
          <label className="champ">
            <span>
              {c.description} <em>({t.commun.facultatif})</em>
            </span>
            <textarea rows={3} value={saisie.description} onChange={(e) => maj("description", e.target.value)} />
          </label>
          {erreur && (
            <p className="message-erreur" role="alert">
              {erreur}
            </p>
          )}
        </div>
        <footer className="modale-pied">
          {evenement && onSupprimer && (
            <button type="button" className="bouton bouton-danger-discret pousse-gauche" onClick={() => onSupprimer(evenement)}>
              {t.commun.supprimer}
            </button>
          )}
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
