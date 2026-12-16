// Formulaire de création / modification d'un objectif (dans une modale).
import { useState, type FormEvent } from "react";
import { useApp } from "../contexte";
import { api, NIVEAUX, STATUTS_OBJECTIF, type Niveau, type Objectif, type SaisieObjectif } from "../lib/api";
import { Modale } from "./Modale";

interface Props {
  objectif?: Objectif; // absent = nouvel objectif
  parentInitial?: Objectif; // pour créer directement un sous-objectif
  objectifs: Objectif[];
  onFermer: () => void;
  onEnregistre: () => void;
}

const rang = (n: Niveau) => NIVEAUX.indexOf(n);

/** Identifiants de l'objectif et de tous ses descendants (ils ne peuvent pas devenir son parent). */
function descendants(id: number, objectifs: Objectif[]): Set<number> {
  const res = new Set([id]);
  let ajoute = true;
  while (ajoute) {
    ajoute = false;
    for (const o of objectifs)
      if (o.parent_id !== null && res.has(o.parent_id) && !res.has(o.id)) {
        res.add(o.id);
        ajoute = true;
      }
  }
  return res;
}

export function FormulaireObjectif({ objectif, parentInitial, objectifs, onFermer, onEnregistre }: Props) {
  const { t, messageErreur } = useApp();
  const niveauParDefaut: Niveau = parentInitial
    ? NIVEAUX[Math.min(rang(parentInitial.niveau) + 1, NIVEAUX.length - 1)]
    : "long_terme";
  const [saisie, setSaisie] = useState<SaisieObjectif>(() => ({
    parent_id: objectif?.parent_id ?? parentInitial?.id ?? null,
    niveau: objectif?.niveau ?? niveauParDefaut,
    titre: objectif?.titre ?? "",
    description: objectif?.description ?? "",
    date_debut: objectif?.date_debut ?? null,
    date_fin: objectif?.date_fin ?? null,
    statut: objectif?.statut ?? "en_cours",
    progression_manuelle: objectif?.progression_manuelle ?? null,
    important: objectif?.important ?? false,
  }));
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const maj = <K extends keyof SaisieObjectif>(cle: K, valeur: SaisieObjectif[K]) =>
    setSaisie((s) => ({ ...s, [cle]: valeur }));

  // Parents possibles : niveau strictement supérieur, et jamais l'objectif lui-même ou un de ses descendants.
  const exclus = objectif ? descendants(objectif.id, objectifs) : new Set<number>();
  const parents = objectifs.filter((o) => rang(o.niveau) < rang(saisie.niveau) && !exclus.has(o.id));

  function changerNiveau(niveau: Niveau) {
    setSaisie((s) => {
      const parent = objectifs.find((o) => o.id === s.parent_id);
      // Un parent devenu incompatible est retiré.
      const garder = parent && rang(parent.niveau) < rang(niveau);
      return { ...s, niveau, parent_id: garder ? s.parent_id : null };
    });
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!saisie.titre.trim()) {
      setErreur(t.formulaire.titreObligatoire);
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      if (objectif) await api.modifierObjectif(objectif.id, saisie);
      else await api.creerObjectif(saisie);
      onEnregistre();
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  const c = t.objectifs.champs;
  const manuel = saisie.progression_manuelle !== null;
  return (
    <Modale titre={objectif ? t.objectifs.modifierObjectif : t.objectifs.nouveau} onFermer={onFermer} largeur={580}>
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
            <textarea rows={2} value={saisie.description} onChange={(e) => maj("description", e.target.value)} />
          </label>
          <div className="champs-ligne">
            <label className="champ">
              <span>{c.niveau}</span>
              <select value={saisie.niveau} onChange={(e) => changerNiveau(e.target.value as Niveau)}>
                {NIVEAUX.map((n) => (
                  <option key={n} value={n}>
                    {t.objectifs.niveaux[n]}
                  </option>
                ))}
              </select>
            </label>
            <label className="champ">
              <span>{c.parent}</span>
              <select
                value={saisie.parent_id ?? ""}
                onChange={(e) => maj("parent_id", e.target.value ? Number(e.target.value) : null)}
                disabled={parents.length === 0}
              >
                <option value="">{t.objectifs.aucunParent}</option>
                {parents.map((o) => (
                  <option key={o.id} value={o.id}>
                    {t.objectifs.niveaux[o.niveau]} · {o.titre}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="aide aide-formulaire">{t.objectifs.parentAide}</p>
          <div className="champs-ligne trois">
            <label className="champ">
              <span>
                {c.debut} <em>({t.commun.facultatif})</em>
              </span>
              <input type="date" value={saisie.date_debut ?? ""} onChange={(e) => maj("date_debut", e.target.value || null)} />
            </label>
            <label className="champ">
              <span>
                {c.fin} <em>({t.commun.facultatif})</em>
              </span>
              <input type="date" value={saisie.date_fin ?? ""} onChange={(e) => maj("date_fin", e.target.value || null)} />
            </label>
            <label className="champ">
              <span>{c.statut}</span>
              <select value={saisie.statut} onChange={(e) => maj("statut", e.target.value as SaisieObjectif["statut"])}>
                {STATUTS_OBJECTIF.map((s) => (
                  <option key={s} value={s}>
                    {t.objectifs.statuts[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="champ groupe-progression">
            <legend>{c.progression}</legend>
            <div className="segments">
              <button type="button" className={manuel ? "" : "actif"} onClick={() => maj("progression_manuelle", null)}>
                {t.objectifs.modeAuto}
              </button>
              <button
                type="button"
                className={manuel ? "actif" : ""}
                onClick={() => maj("progression_manuelle", objectif?.progression_auto ?? objectif?.progression ?? 0)}
              >
                {t.objectifs.modeManuel}
              </button>
            </div>
            {manuel ? (
              <div className="curseur-ligne">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={saisie.progression_manuelle ?? 0}
                  onChange={(e) => maj("progression_manuelle", Number(e.target.value))}
                  aria-label={c.progression}
                />
                <strong>{saisie.progression_manuelle} %</strong>
              </div>
            ) : (
              <p className="aide">
                {t.objectifs.autoAide}
                {objectif && (
                  <>
                    <br />
                    {t.objectifs.autoActuelle(objectif.progression_auto)}
                  </>
                )}
              </p>
            )}
          </fieldset>
          <label className="case">
            <input type="checkbox" checked={saisie.important} onChange={(e) => maj("important", e.target.checked)} />
            {c.important}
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
