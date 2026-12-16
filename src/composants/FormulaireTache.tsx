// Formulaire de création / modification d'une tâche (dans une modale).
import { useState, type FormEvent } from "react";
import { useApp } from "../contexte";
import { api, PRIORITES, STATUTS, type Objectif, type SaisieTache, type Statut, type Tache } from "../lib/api";
import { Modale } from "./Modale";

interface Props {
  tache?: Tache; // absente = nouvelle tâche
  statutInitial?: Statut;
  categories: string[];
  /** Objectifs proposés pour le lien (V2). */
  objectifs?: Objectif[];
  objectifInitial?: number;
  onFermer: () => void;
  onEnregistre: (t: Tache) => void;
}

export function FormulaireTache({
  tache,
  statutInitial = "a_faire",
  categories,
  objectifs = [],
  objectifInitial,
  onFermer,
  onEnregistre,
}: Props) {
  const { t, messageErreur } = useApp();
  const [saisie, setSaisie] = useState<SaisieTache>(() => ({
    titre: tache?.titre ?? "",
    description: tache?.description ?? "",
    priorite: tache?.priorite ?? "normale",
    echeance: tache?.echeance ?? null,
    categorie: tache?.categorie ?? "",
    statut: tache?.statut ?? statutInitial,
    objectif_id: tache ? tache.objectif_id : (objectifInitial ?? null),
  }));
  // Objectifs proposés : ceux en cours ou en pause, plus celui déjà lié s'il est terminé.
  const choix = objectifs.filter(
    (o) => o.statut === "en_cours" || o.statut === "en_pause" || o.id === saisie.objectif_id,
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const maj = <K extends keyof SaisieTache>(cle: K, valeur: SaisieTache[K]) =>
    setSaisie((s) => ({ ...s, [cle]: valeur }));

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!saisie.titre.trim()) {
      setErreur(t.formulaire.titreObligatoire);
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      const resultat = tache ? await api.modifierTache(tache.id, saisie) : await api.creerTache(saisie);
      onEnregistre(resultat);
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  const c = t.taches.champs;
  return (
    <Modale titre={tache ? t.taches.modifierTache : t.taches.nouvelle} onFermer={onFermer}>
      <form onSubmit={soumettre} noValidate>
        <div className="modale-corps formulaire">
          <label className="champ">
            <span>{c.titre}</span>
            <input
              autoFocus
              value={saisie.titre}
              maxLength={200}
              onChange={(e) => maj("titre", e.target.value)}
              aria-invalid={!!erreur && !saisie.titre.trim()}
            />
          </label>
          <label className="champ">
            <span>
              {c.description} <em>({t.commun.facultatif})</em>
            </span>
            <textarea rows={3} value={saisie.description} onChange={(e) => maj("description", e.target.value)} />
          </label>
          <div className="champs-ligne">
            <label className="champ">
              <span>{c.priorite}</span>
              <select value={saisie.priorite} onChange={(e) => maj("priorite", e.target.value as SaisieTache["priorite"])}>
                {PRIORITES.map((p) => (
                  <option key={p} value={p}>
                    {t.taches.priorites[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="champ">
              <span>{c.statut}</span>
              <select value={saisie.statut} onChange={(e) => maj("statut", e.target.value as Statut)}>
                {STATUTS.map((s) => (
                  <option key={s} value={s}>
                    {t.taches.colonnes[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="champs-ligne">
            <label className="champ">
              <span>
                {c.echeance} <em>({t.commun.facultatif})</em>
              </span>
              <input
                type="date"
                value={saisie.echeance ?? ""}
                onChange={(e) => maj("echeance", e.target.value || null)}
              />
            </label>
            <label className="champ">
              <span>
                {c.categorie} <em>({t.commun.facultatif})</em>
              </span>
              <input
                list="categories-taches"
                value={saisie.categorie}
                maxLength={60}
                onChange={(e) => maj("categorie", e.target.value)}
              />
              <datalist id="categories-taches">
                {categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </label>
          </div>
          {choix.length > 0 && (
            <label className="champ">
              <span>
                {c.objectif} <em>({t.commun.facultatif})</em>
              </span>
              <select
                value={saisie.objectif_id ?? ""}
                onChange={(e) => maj("objectif_id", e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">{t.taches.aucunObjectif}</option>
                {choix.map((o) => (
                  <option key={o.id} value={o.id}>
                    {t.objectifs.niveaux[o.niveau]} · {o.titre}
                  </option>
                ))}
              </select>
            </label>
          )}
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
