// Rituel du matin (première ouverture de la journée) et clôture du soir (à partir de 18 h).
import { useMemo, useState } from "react";
import { useApp } from "../contexte";
import type { Tache } from "../lib/api";
import { useDonnees } from "../magasin";
import { ajouterJours, debutSemaine } from "../lib/dates";
import { Modale } from "./Modale";

const tacheEnRetard = (x: Tache, jour: string) =>
  x.statut !== "termine" && ((!!x.echeance && x.echeance < jour) || (!!x.jour_planifie && x.jour_planifie < jour));

/** Deux minutes : l'intention, les trois parmi les tâches prévues ou en retard, les rituels du jour. */
export function RituelMatin({ onFermer }: { onFermer: () => void }) {
  const { t } = useApp();
  const a = t.accueil;
  const { taches, habitudes, journee, jour, definirIntention, planifierTache, marquerRituel } = useDonnees();
  const [intention, setIntention] = useState(journee.intention);
  const candidates = useMemo(
    () =>
      taches
        .filter((x) => x.statut !== "termine" && (x.jour_planifie === jour || tacheEnRetard(x, jour) || x.echeance === jour))
        .sort((u, v) => (u.rang_du_jour ?? 9) - (v.rang_du_jour ?? 9)),
    [taches, jour],
  );
  const [choisies, setChoisies] = useState<number[]>(() =>
    taches
      .filter((x) => x.jour_planifie === jour && x.rang_du_jour)
      .sort((u, v) => (u.rang_du_jour ?? 0) - (v.rang_du_jour ?? 0))
      .map((x) => x.id)
      .slice(0, 3),
  );

  const basculer = (id: number) =>
    setChoisies((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length < 3 ? [...l, id] : l));

  const plusTard = () => {
    marquerRituel("matin");
    onFermer();
  };

  const commencer = async () => {
    onFermer();
    if (intention.trim() !== journee.intention) await definirIntention(intention);
    // Les tâches retirées perdent leur place ; les choisies prennent la leur, dans l'ordre du choix.
    for (const x of taches.filter((x) => x.jour_planifie === jour && x.rang_du_jour && !choisies.includes(x.id)))
      await planifierTache(x, jour, null);
    for (const [i, id] of choisies.entries()) {
      const x = taches.find((y) => y.id === id);
      if (x && !(x.jour_planifie === jour && x.rang_du_jour === i + 1)) await planifierTache(x, jour, i + 1);
    }
    await marquerRituel("matin");
  };

  return (
    <Modale titre={a.matinTitre} onFermer={plusTard} largeur={560}>
      <div className="modale-corps rituel-panneau">
        <label className="champ">
          <span className="intitule">{a.matinIntention}</span>
          <input autoFocus value={intention} maxLength={300} placeholder={a.intentionVide} onChange={(e) => setIntention(e.target.value)} />
        </label>
        <div>
          <p className="intitule">{a.matinTrois}</p>
          {candidates.length === 0 ? (
            <p className="texte-doux">{a.matinAucuneTache}</p>
          ) : (
            <ul className="liste-choix-matin">
              {candidates.map((x) => {
                const rang = choisies.indexOf(x.id);
                return (
                  <li key={x.id}>
                    <button
                      className={`choix-matin${rang >= 0 ? " choisie" : ""}`}
                      aria-pressed={rang >= 0}
                      disabled={rang < 0 && choisies.length >= 3}
                      onClick={() => basculer(x.id)}
                    >
                      <span className="rang-matin">{rang >= 0 ? rang + 1 : ""}</span>
                      <span className="ligne-titre">{x.titre}</span>
                      {tacheEnRetard(x, jour) && <span className="etiquette en-retard">{a.enRetard}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {habitudes.length > 0 && (
          <div>
            <p className="intitule">{a.matinRituels}</p>
            <p className="texte-doux">{habitudes.map((h) => h.nom).join(" · ")}</p>
          </div>
        )}
      </div>
      <footer className="modale-pied">
        <button className="bouton" onClick={plusTard}>
          {a.plusTard}
        </button>
        <button className="bouton bouton-principal" onClick={commencer}>
          {a.commencer}
        </button>
      </footer>
    </Modale>
  );
}

type Choix = "demain" | "semaine" | "sans" | "laisser";

/** Jour de « plus tard cette semaine » : après-demain, ou dimanche si après-demain tombe la semaine suivante
 *  (le samedi, dimanche est déjà « demain » : on prend alors après-demain). */
export function jourPlusTard(jour: string): string {
  const dimanche = ajouterJours(debutSemaine(jour), 6);
  const apresDemain = ajouterJours(jour, 2);
  return apresDemain <= dimanche || dimanche <= ajouterJours(jour, 1) ? apresDemain : dimanche;
}

/** Ce qui est fait, et ce qui reste : demain, plus tard cette semaine, sans date, ou laisser. */
export function RituelSoir({ onFermer }: { onFermer: () => void }) {
  const { t, notifier } = useApp();
  const a = t.accueil;
  const { taches, jour, planifierTache, marquerRituel } = useDonnees();
  const duJour = taches.filter((x) => x.jour_planifie === jour);
  const faites = duJour.filter((x) => x.statut === "termine");
  const reste = duJour.filter((x) => x.statut !== "termine");
  const [choix, setChoix] = useState<Record<number, Choix>>(() => Object.fromEntries(reste.map((x) => [x.id, "demain"])));

  const cloturer = async () => {
    onFermer();
    let n = 0;
    for (const x of reste) {
      const c = choix[x.id] ?? "demain";
      if (c === "laisser") continue;
      const cible = c === "demain" ? ajouterJours(jour, 1) : c === "semaine" ? jourPlusTard(jour) : null;
      await planifierTache(x, cible, null);
      n++;
    }
    await marquerRituel("soir");
    notifier(n ? `${a.journeeCloturee} · ${a.reportee(n)}` : a.journeeCloturee);
  };

  const options: [Choix, string][] = [
    ["demain", a.reporterDemain],
    ["semaine", a.reporterSemaine],
    ["sans", a.reporterSansDate],
    ["laisser", a.garder],
  ];

  return (
    <Modale titre={a.soirTitre} onFermer={onFermer} largeur={600}>
      <div className="modale-corps rituel-panneau">
        <div>
          <p className="intitule">{a.soirFait(faites.length)}</p>
          {faites.length > 0 && <p className="texte-doux">{faites.map((x) => x.titre).join(" · ")}</p>}
        </div>
        <div>
          <p className="intitule">{a.soirReste}</p>
          {reste.length === 0 ? (
            <p className="texte-doux">{a.soirRien}</p>
          ) : (
            <ul className="liste-report">
              {reste.map((x) => (
                <li key={x.id}>
                  <span className="ligne-titre">{x.titre}</span>
                  <div className="segments" role="radiogroup" aria-label={x.titre}>
                    {options.map(([v, libelle]) => (
                      <button
                        key={v}
                        role="radio"
                        aria-checked={choix[x.id] === v}
                        className={`segment${choix[x.id] === v ? " actif" : ""}`}
                        onClick={() => setChoix((c) => ({ ...c, [x.id]: v }))}
                      >
                        {libelle}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <footer className="modale-pied">
        <button className="bouton" onClick={onFermer}>
          {t.commun.annuler}
        </button>
        <button className="bouton bouton-principal" onClick={cloturer}>
          {a.soirValider}
        </button>
      </footer>
    </Modale>
  );
}
