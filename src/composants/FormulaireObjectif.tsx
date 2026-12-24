// Formulaire de création / modification d'un objectif (dans une modale) : un cap, ou un jalon
// daté qui appartient à un cap (V2.5, étape 7).
import { useState, type FormEvent } from "react";
import { useApp } from "../contexte";
import { api, STATUTS_OBJECTIF, type Objectif, type SaisieObjectif, type TypeObjectif } from "../lib/api";
import { Modale } from "./Modale";

interface Props {
  objectif?: Objectif; // absent = nouvel objectif
  parentInitial?: Objectif; // pour créer directement un jalon de ce cap
  objectifs: Objectif[];
  onFermer: () => void;
  onEnregistre: () => void;
}

export function FormulaireObjectif({ objectif, parentInitial, objectifs, onFermer, onEnregistre }: Props) {
  const { t, messageErreur } = useApp();
  const [saisie, setSaisie] = useState<SaisieObjectif>(() => ({
    parent_id: objectif?.parent_id ?? parentInitial?.id ?? null,
    type: objectif?.type ?? (parentInitial ? "jalon" : "cap"),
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

  // Caps possibles pour un jalon (jamais l'objectif lui-même).
  const caps = objectifs.filter((o) => o.type === "cap" && o.id !== objectif?.id);
  const aDesJalons = !!objectif && objectifs.some((o) => o.parent_id === objectif.id);
  const jalon = saisie.type === "jalon";

  const changerType = (type: TypeObjectif) =>
    setSaisie((s) => ({ ...s, type, parent_id: type === "cap" ? null : (s.parent_id ?? caps[0]?.id ?? null) }));

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!saisie.titre.trim()) {
      setErreur(t.formulaire.titreObligatoire);
      return;
    }
    if (jalon && saisie.parent_id === null) {
      setErreur(t.erreurs.jalon_sans_cap);
      return;
    }
    if (jalon && !saisie.date_fin) {
      setErreur(t.erreurs.jalon_sans_date);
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
    <Modale titre={objectif ? t.objectifs.modifierObjectif : jalon ? t.objectifs.nouveauJalon : t.objectifs.nouveau} onFermer={onFermer} largeur={580}>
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
          <div className="champ" role="group" aria-label={c.type}>
            <span>{c.type}</span>
            <div className="segments">
              {(["cap", "jalon"] as TypeObjectif[]).map((ty) => (
                <button
                  key={ty}
                  type="button"
                  className={saisie.type === ty ? "actif" : ""}
                  disabled={ty === "jalon" && (aDesJalons || caps.length === 0)}
                  onClick={() => changerType(ty)}
                >
                  {t.objectifs.types[ty]}
                </button>
              ))}
            </div>
          </div>
          <p className="aide aide-formulaire">
            {aDesJalons ? t.objectifs.capAvecJalons : caps.length === 0 && !jalon ? `${t.objectifs.typeAide} ${t.objectifs.aucunCap}` : t.objectifs.typeAide}
          </p>
          {jalon && (
            <label className="champ">
              <span>{c.cap}</span>
              <select
                value={saisie.parent_id ?? ""}
                onChange={(e) => maj("parent_id", e.target.value ? Number(e.target.value) : null)}
                aria-invalid={!!erreur && saisie.parent_id === null}
              >
                <option value="" disabled>
                  {t.objectifs.choisirCap}
                </option>
                {caps.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.titre}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="champs-ligne trois">
            <label className="champ">
              <span>
                {c.debut} <em>({t.commun.facultatif})</em>
              </span>
              <input type="date" value={saisie.date_debut ?? ""} onChange={(e) => maj("date_debut", e.target.value || null)} />
            </label>
            <label className="champ">
              {jalon ? (
                <span>{c.dateCible}</span>
              ) : (
                <span>
                  {c.fin} <em>({t.commun.facultatif})</em>
                </span>
              )}
              <input
                type="date"
                value={saisie.date_fin ?? ""}
                onChange={(e) => maj("date_fin", e.target.value || null)}
                aria-invalid={!!erreur && jalon && !saisie.date_fin}
              />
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
