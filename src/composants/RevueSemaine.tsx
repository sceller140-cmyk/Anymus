// Revue de la semaine (V2.5, étape 10) : trois écrans. 1. Ce qui est fait (avec une petite
// célébration). 2. Ce qui glisse : tâches en retard ou reportées, à replanifier lundi, à garder sans
// date ou à supprimer (chaque geste propose Annuler). 3. Les trois de la semaine prochaine, enregistrés
// dans la base et affichés en tête de la vue Semaine.
import { useMemo, useState } from "react";
import { useApp } from "../contexte";
import { api, type Revue, type Tache } from "../lib/api";
import { useDonnees } from "../magasin";
import { ajouterJours, jourDepuisIso } from "../lib/dates";
import { nommerJour } from "../lib/capture";
import { Modale } from "./Modale";
import { glisse } from "../lib/bilan";

export function RevueSemaine({ lundi, revue, onFermer }: { lundi: string; revue: Revue | null; onFermer: () => void }) {
  const { t, messageErreur, notifier } = useApp();
  const r = t.bilan.revue;
  const { jour, taches, objectifs, planifierTache, supprimer, tacheEnregistree, annoncer } = useDonnees();
  const [ecran, setEcran] = useState(1);
  const [choix, setChoix] = useState<string[]>(revue?.choix ?? []);
  const [envoi, setEnvoi] = useState(false);
  // Tâches déjà traitées sur l'écran 2 : leur geste remplace les boutons (Annuler le défait).
  const [traitees, setTraitees] = useState<Record<number, keyof typeof r.traitee>>({});
  const marquer = (id: number, geste: keyof typeof r.traitee | null) =>
    setTraitees((x) => {
      const y = { ...x };
      if (geste) y[id] = geste;
      else delete y[id];
      return y;
    });

  // La semaine revue : les sept jours avant le lundi préparé.
  const debut = ajouterJours(lundi, -7);
  const fin = ajouterJours(lundi, -1);
  const faites = useMemo(
    () =>
      taches
        .filter((x) => x.statut === "termine" && x.termine_le && jourDepuisIso(x.termine_le) >= debut && jourDepuisIso(x.termine_le) <= fin)
        .sort((a, b) => (a.termine_le ?? "").localeCompare(b.termine_le ?? "")),
    [taches, debut, fin],
  );
  // La liste est figée à l'ouverture de l'écran : une tâche traitée reste visible avec son geste.
  const [idsGlissent] = useState(() => new Set(taches.filter((x) => glisse(x, jour)).map((x) => x.id)));
  const glissent = taches.filter((x) => idsGlissent.has(x.id));
  const jalons = objectifs.filter((o) => o.type === "jalon" && o.statut === "en_cours");
  // Les tâches de la semaine préparée d'abord, puis les autres à faire.
  const candidates = taches
    .filter((x) => x.statut !== "termine")
    .sort((a, b) => {
      const dans = (x: Tache) => (x.jour_planifie && x.jour_planifie >= lundi && x.jour_planifie <= ajouterJours(lundi, 6) ? 0 : 1);
      return dans(a) - dans(b) || (a.jour_planifie ?? "9999").localeCompare(b.jour_planifie ?? "9999") || a.position - b.position;
    });

  function basculer(cle: string) {
    setChoix((c) => (c.includes(cle) ? c.filter((x) => x !== cle) : c.length < 3 ? [...c, cle] : c));
  }

  function replanifier(x: Tache) {
    const avant = { jour: x.jour_planifie, rang: x.rang_du_jour };
    planifierTache(x, lundi, null);
    marquer(x.id, "lundi");
    annoncer(r.deplacee(nommerJour(lundi, jour)), () => {
      planifierTache({ ...x, jour_planifie: lundi, rang_du_jour: null }, avant.jour, avant.rang);
      marquer(x.id, null);
    });
  }

  async function sansDate(x: Tache) {
    const saisie = {
      titre: x.titre,
      description: x.description,
      priorite: x.priorite,
      echeance: null,
      categorie: x.categorie,
      statut: x.statut,
      objectif_id: x.objectif_id,
      jour_planifie: null,
      heure_debut: null,
      heure_fin: null,
      duree_estimee_min: x.duree_estimee_min,
      rang_du_jour: null,
    };
    try {
      tacheEnregistree(await api.modifierTache(x.id, saisie));
      marquer(x.id, "sansDate");
      annoncer(r.sansDateFait, async () => {
        marquer(x.id, null);
        tacheEnregistree(
          await api.modifierTache(x.id, {
            ...saisie,
            echeance: x.echeance,
            jour_planifie: x.jour_planifie,
            heure_debut: x.heure_debut,
            heure_fin: x.heure_fin,
            rang_du_jour: x.rang_du_jour,
          }),
        );
      });
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function enregistrer() {
    setEnvoi(true);
    try {
      await api.revueEnregistrer(lundi, choix);
      notifier(r.enregistree, "succes");
      onFermer();
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    } finally {
      setEnvoi(false);
    }
  }

  const titres = [r.fait, r.glisse, r.trois];

  return (
    <Modale titre={r.titre} onFermer={onFermer} largeur={620}>
      <div className="revue">
        <p className="revue-etape texte-pale">
          {r.etape(ecran)} · {titres[ecran - 1]}
        </p>

        {ecran === 1 && (
          <div className="revue-ecran" key="1">
            <div className="revue-bravo">
              <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
                <circle className="revue-bravo-cercle" cx="20" cy="20" r="17" />
                <path className="revue-bravo-coche" d="M12 20.5l5.5 5.5L28 15" />
              </svg>
              <div>
                <strong>{r.faitResume(faites.length)}</strong>
                {faites.length > 0 && <span className="texte-doux"> {r.faitBravo}</span>}
              </div>
            </div>
            <ul className="revue-liste">
              {faites.map((x, i) => (
                <li key={x.id} className="revue-fait" style={{ ["--i" as string]: i }}>
                  {x.titre}
                </li>
              ))}
            </ul>
          </div>
        )}

        {ecran === 2 && (
          <div className="revue-ecran" key="2">
            <p className="texte-doux">{glissent.length ? r.glisseAide : r.glisseVide}</p>
            <ul className="revue-liste">
              {glissent.map((x) => (
                <li key={x.id} className="revue-glisse">
                  <div className="revue-glisse-texte">
                    <span>{x.titre}</span>
                    <span className="texte-pale">
                      {[x.nb_reports >= 2 ? r.reportee(x.nb_reports) : null, (x.echeance && x.echeance < jour) || (x.jour_planifie && x.jour_planifie < jour) ? r.enRetard : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  {traitees[x.id] ? (
                    <span className="revue-traitee">{r.traitee[traitees[x.id]]}</span>
                  ) : (
                    <div className="revue-actions">
                      <button className="bouton bouton-discret" onClick={() => replanifier(x)} title={r.lundiAide}>
                        {r.lundi}
                      </button>
                      <button className="bouton bouton-discret" onClick={() => sansDate(x)}>
                        {r.sansDate}
                      </button>
                      <button className="bouton bouton-discret bouton-danger-discret" onClick={() => supprimer("tache", x.id, x.titre)}>
                        {r.supprimer}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {ecran === 3 && (
          <div className="revue-ecran" key="3">
            <p className="texte-doux">{r.troisAide(choix.length)}</p>
            {candidates.length + jalons.length === 0 && <p className="texte-doux">{r.troisVide}</p>}
            <ul className="revue-liste revue-choix">
              {jalons.map((o) => {
                const cle = `j:${o.id}`;
                return (
                  <li key={cle}>
                    <label className={choix.includes(cle) ? "choisi" : ""}>
                      <input type="checkbox" checked={choix.includes(cle)} disabled={!choix.includes(cle) && choix.length >= 3} onChange={() => basculer(cle)} />
                      <span className="revue-genre">{r.jalon}</span>
                      <span>{o.titre}</span>
                    </label>
                  </li>
                );
              })}
              {candidates.map((x) => {
                const cle = `t:${x.id}`;
                return (
                  <li key={cle}>
                    <label className={choix.includes(cle) ? "choisi" : ""}>
                      <input type="checkbox" checked={choix.includes(cle)} disabled={!choix.includes(cle) && choix.length >= 3} onChange={() => basculer(cle)} />
                      <span>{x.titre}</span>
                      {x.jour_planifie && <span className="texte-pale revue-jour">{nommerJour(x.jour_planifie, jour)}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <footer className="revue-pied">
          {ecran > 1 ? (
            <button className="bouton" onClick={() => setEcran(ecran - 1)}>
              {r.precedent}
            </button>
          ) : (
            <span />
          )}
          {ecran < 3 ? (
            <button className="bouton bouton-principal" onClick={() => setEcran(ecran + 1)}>
              {r.suivant}
            </button>
          ) : (
            <button className="bouton bouton-principal" onClick={enregistrer} disabled={envoi}>
              {r.enregistrer}
            </button>
          )}
        </footer>
      </div>
    </Modale>
  );
}
