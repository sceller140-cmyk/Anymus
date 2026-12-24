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
  /** Jour prévu pour une nouvelle tâche (vue Jour). */
  jourInitial?: string;
  onFermer: () => void;
  onEnregistre: (t: Tache) => void;
  /** Bouton Supprimer (avec Annuler) dans le pied, pour une tâche existante. */
  onSupprimer?: (t: Tache) => void;
}

export function FormulaireTache({
  tache,
  statutInitial = "a_faire",
  categories,
  objectifs = [],
  objectifInitial,
  jourInitial,
  onFermer,
  onEnregistre,
  onSupprimer,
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
    jour_planifie: tache ? tache.jour_planifie : (jourInitial ?? null),
    heure_debut: tache?.heure_debut ?? null,
    heure_fin: tache?.heure_fin ?? null,
    duree_estimee_min: tache?.duree_estimee_min ?? null,
    rang_du_jour: tache?.rang_du_jour ?? null,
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
                {/* « En cours » n'est plus proposé depuis la vue Semaine (étape 8). */}
                {STATUTS.filter((s) => s !== "en_cours" || saisie.statut === "en_cours").map((s) => (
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
          <div className="champs-ligne">
            <label className="champ">
              <span>
                {c.jourPlanifie} <em>({t.commun.facultatif})</em>
              </span>
              <input
                type="date"
                value={saisie.jour_planifie ?? ""}
                onChange={(e) => {
                  const jour = e.target.value || null;
                  // Sans jour, ni créneau ni place parmi « les trois ».
                  setSaisie((s) => ({
                    ...s,
                    jour_planifie: jour,
                    ...(jour ? {} : { heure_debut: null, heure_fin: null, rang_du_jour: null }),
                  }));
                }}
              />
            </label>
            <label className="champ">
              <span>
                {c.debut} <em>({t.commun.facultatif})</em>
              </span>
              <input
                type="time"
                value={saisie.heure_debut ?? ""}
                disabled={!saisie.jour_planifie}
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
                disabled={!saisie.heure_debut}
                onChange={(e) => maj("heure_fin", e.target.value || null)}
              />
            </label>
            <label className="champ">
              <span>
                {c.duree} <em>({t.commun.facultatif})</em>
              </span>
              <input
                type="number"
                min={1}
                max={1440}
                step={5}
                value={saisie.duree_estimee_min ?? ""}
                onChange={(e) => maj("duree_estimee_min", e.target.value ? Math.round(Number(e.target.value)) : null)}
              />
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
                    {t.objectifs.types[o.type]} · {o.titre}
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
          {tache && onSupprimer && (
            <button type="button" className="bouton bouton-danger-discret pousse-gauche" onClick={() => onSupprimer(tache)}>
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
