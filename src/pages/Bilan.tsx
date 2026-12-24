// Vue Bilan (V2.5, étape 10) : la semaine vue en arrière. Quatre chiffres et leur écart avec la
// semaine précédente, le focus jour par jour, trois observations au plus (des faits, avec leurs
// données) et les suggestions à part, puis la revue de la semaine. Tout est calculé par la partie
// Rust (src-tauri/src/bilan.rs), sur la base locale.
import { useEffect, useState } from "react";
import { useApp } from "../contexte";
import { api, type Bilan as DonneesBilan, type Observation, type Revue } from "../lib/api";
import { useDonnees } from "../magasin";
import { useFocus } from "../focus";
import { ajouterJours, debutSemaine, formaterDateCourte, formaterJour, heureDuJour } from "../lib/dates";
import { dureeLisible } from "../lib/focus";
import { useCompteur } from "../lib/compteur";
import { Icone } from "../composants/Icone";
import { RevueSemaine } from "../composants/RevueSemaine";
import { lundiDeLaRevue, momentDeLaRevue } from "../lib/bilan";

function Chiffre({ libelle, valeur, format, ecart }: { libelle: string; valeur: number; format: (n: number) => string; ecart: string }) {
  const v = useCompteur(valeur, 600, 0);
  return (
    <div className="bilan-chiffre">
      <span className="bilan-chiffre-valeur">{format(Math.round(v))}</span>
      <span className="bilan-chiffre-libelle">{libelle}</span>
      <span className="bilan-chiffre-ecart texte-pale">{ecart}</span>
    </div>
  );
}

function texteObservation(o: Observation, t: ReturnType<typeof useApp>["t"]): string {
  const r = t.bilan.regles;
  switch (o.regle) {
    case "reportee":
      return r.reportee(o.titre, o.fois);
    case "rituel":
      return r.rituel(o.nom, o.faits, o.attendus);
    case "creneau":
      return r.creneau(o.debut_h, o.fin_h, o.sessions, o.total);
    case "semaine_prochaine":
      return r.semaineProchaine(o.titre, formaterJour(o.date, t.locale, { weekday: "long", day: "numeric", month: "long" }));
  }
}

export function Bilan() {
  const { t } = useApp();
  const b = t.bilan;
  const { jour, taches, objectifs, habitudes, evenements } = useDonnees();
  const { totaux } = useFocus();
  const actuel = debutSemaine(jour);
  const [lundi, setLundi] = useState(actuel);
  const [bilan, setBilan] = useState<DonneesBilan | null>(null);
  const [erreur, setErreur] = useState(false);
  const [revueOuverte, setRevueOuverte] = useState(false);
  const [revue, setRevue] = useState<Revue | null>(null);
  // Les barres partent de zéro à l'arrivée sur la vue, puis montent.
  const [monte, setMonte] = useState(false);

  const heure = heureDuJour();
  const lundiRevue = lundiDeLaRevue(jour, heure);
  const proposee = momentDeLaRevue(jour, heure);

  useEffect(() => {
    let vivant = true;
    api
      .bilan(lundi)
      .then((x) => vivant && (setBilan(x), setErreur(false)))
      .catch(() => vivant && setErreur(true));
    return () => {
      vivant = false;
    };
    // Relu dès que les données changent (tâche cochée, session terminée, rituel coché…).
  }, [lundi, taches, objectifs, habitudes, evenements, totaux]);

  useEffect(() => {
    let vivant = true;
    api.revueLire(lundiRevue).then((r) => vivant && setRevue(r)).catch(() => {});
    return () => {
      vivant = false;
    };
  }, [lundiRevue, revueOuverte]);

  useEffect(() => {
    if (!bilan || monte) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setMonte(true)));
    return () => cancelAnimationFrame(id);
  }, [bilan, monte]);

  const fin = ajouterJours(lundi, 6);
  const c = bilan?.chiffres;
  const p = bilan?.precedente;
  const max = Math.max(1, ...(bilan?.focus_par_jour ?? [0]));

  return (
    <div className="page bilan">
      <header className="page-entete">
        <h1>{b.titre}</h1>
        {!proposee && (
          <button className="bouton bouton-discret" onClick={() => setRevueOuverte(true)}>
            {revue?.faite_le ? b.revue.refaire : b.revue.ouvrir}
          </button>
        )}
      </header>

      <div className="barre-agenda">
        <div className="navigation-dates">
          <button className="bouton-icone" onClick={() => setLundi(ajouterJours(lundi, -7))} title={b.precedente} aria-label={b.precedente}>
            <Icone nom="gauche" />
          </button>
          <button className="bouton" onClick={() => setLundi(actuel)} disabled={lundi === actuel}>
            {b.cetteSemaine}
          </button>
          <button
            className="bouton-icone"
            onClick={() => setLundi(ajouterJours(lundi, 7))}
            disabled={lundi >= actuel}
            title={b.suivante}
            aria-label={b.suivante}
          >
            <Icone nom="droite" />
          </button>
        </div>
        <h2 className="titre-periode">{b.du(formaterDateCourte(lundi, t.locale), formaterDateCourte(fin, t.locale))}</h2>
      </div>

      {proposee && (
        <section className="carte bilan-revue">
          <div>
            <h3>{revue?.faite_le ? b.revue.faite : b.revue.proposer}</h3>
            {!revue?.faite_le && <p className="texte-doux">{b.revue.proposerAide}</p>}
          </div>
          <button className={`bouton${revue?.faite_le ? "" : " bouton-principal"}`} onClick={() => setRevueOuverte(true)}>
            {revue?.faite_le ? b.revue.refaire : b.revue.proposer}
          </button>
        </section>
      )}

      {erreur && <p className="texte-doux">{b.erreur}</p>}

      {c && p && bilan && (
        <>
          <section className="bilan-chiffres" aria-label={b.vsPrecedente}>
            <Chiffre libelle={b.chiffres.taches} valeur={c.taches_terminees} format={String} ecart={b.ecart(c.taches_terminees - p.taches_terminees)} />
            <Chiffre libelle={b.chiffres.focus} valeur={c.focus_min} format={dureeLisible} ecart={b.ecartMinutes(c.focus_min - p.focus_min)} />
            {c.regularite === null ? (
              <div className="bilan-chiffre">
                <span className="bilan-chiffre-valeur bilan-chiffre-vide">—</span>
                <span className="bilan-chiffre-libelle">{b.chiffres.regularite}</span>
                <span className="bilan-chiffre-ecart texte-pale">{b.aucunRituel}</span>
              </div>
            ) : (
              <Chiffre
                libelle={b.chiffres.regularite}
                valeur={c.regularite}
                format={(n) => `${n} %`}
                ecart={p.regularite === null ? "—" : b.ecartPoints(c.regularite - p.regularite)}
              />
            )}
            <Chiffre libelle={b.chiffres.jalons} valeur={c.jalons_atteints} format={String} ecart={b.ecart(c.jalons_atteints - p.jalons_atteints)} />
          </section>

          <section className="carte bilan-graphique">
            <h3>{b.graphique}</h3>
            <div className="bilan-barres" role="list">
              {bilan.focus_par_jour.map((m, i) => {
                const d = ajouterJours(lundi, i);
                const nom = formaterJour(d, t.locale, { weekday: "short" });
                const aide = b.graphiqueAide(formaterJour(d, t.locale, { weekday: "long", day: "numeric" }), dureeLisible(m));
                return (
                  <div key={d} className={`bilan-colonne${d === jour ? " aujourdhui" : ""}${d > jour ? " a-venir" : ""}`} role="listitem" title={aide} aria-label={aide}>
                    <span className="bilan-barre-valeur texte-pale">{m ? dureeLisible(m) : ""}</span>
                    <div className="bilan-barre-zone">
                      <div className="bilan-barre" style={{ height: monte ? `${(m / max) * 100}%` : "0%" }} />
                    </div>
                    <span className="bilan-barre-jour">{nom}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="carte bilan-observations">
            <h3>{b.observations}</h3>
            {!bilan.donnees_suffisantes && <p className="texte-doux">{b.insuffisant(bilan.jours_usage)}</p>}
            {bilan.observations.length === 0 && bilan.donnees_suffisantes && <p className="texte-doux">{b.aucuneObservation}</p>}
            <ul>
              {bilan.observations.map((o, i) => (
                <li key={i} className="bilan-observation">
                  <span className="bilan-etiquette">{b.observation}</span>
                  <span>{texteObservation(o, t)}</span>
                </li>
              ))}
              {bilan.suggestions.map((s, i) => (
                <li key={`s${i}`} className="bilan-observation suggestion">
                  <span className="bilan-etiquette">{b.suggestion}</span>
                  <span>{b.regles.decouper(s.titre)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {revueOuverte && <RevueSemaine lundi={lundiRevue} revue={revue} onFermer={() => setRevueOuverte(false)} />}
    </div>
  );
}
