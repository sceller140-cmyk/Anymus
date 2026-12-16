// Habitudes (V2) : suivi quotidien sur une semaine, séries, taux de réussite, calendrier de régularité, historique.
// Les jours sont des dates locales AAAA-MM-JJ (heure du Cameroun) ; les calculs de séries et de taux
// sont faits côté Rust (src-tauri/src/habitudes.rs).
import { useCallback, useEffect, useState } from "react";
import { useApp } from "../contexte";
import { api, type Habitude } from "../lib/api";
import { ajouterJours, aujourdhui, debutSemaine, formaterDateCourte, formaterJour } from "../lib/dates";
import { FormulaireHabitude } from "../composants/FormulaireHabitude";
import { Confirmation } from "../composants/Modale";
import { Icone } from "../composants/Icone";

export function Habitudes() {
  const { t, messageErreur, notifier } = useApp();
  const jour = aujourdhui();
  const [habitudes, setHabitudes] = useState<Habitude[] | null>(null);
  const [lundi, setLundi] = useState(() => debutSemaine(jour));
  const [ouverts, setOuverts] = useState<Set<number>>(new Set());
  const [edition, setEdition] = useState<{ habitude?: Habitude } | null>(null);
  const [aSupprimer, setASupprimer] = useState<Habitude | null>(null);

  const charger = useCallback(async () => {
    try {
      setHabitudes(await api.habitudes(jour));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }, [jour, messageErreur, notifier]);

  useEffect(() => {
    charger();
  }, [charger]);

  const cocher = useCallback(
    async (h: Habitude, date: string) => {
      const faite = !h.validations.includes(date);
      // Affichage immédiat, puis rechargement des statistiques calculées.
      setHabitudes((l) =>
        (l ?? []).map((x) =>
          x.id === h.id
            ? { ...x, validations: faite ? [...x.validations, date].sort() : x.validations.filter((d) => d !== date) }
            : x,
        ),
      );
      try {
        await api.cocherHabitude(h.id, date, faite);
      } catch (e) {
        notifier(messageErreur(e), "erreur");
      }
      charger();
    },
    [charger, messageErreur, notifier],
  );

  if (!habitudes) return <p className="vide">{t.commun.chargement}</p>;

  const h = t.habitudes;
  const semaine = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
  const lundiActuel = debutSemaine(jour);
  const faitesAujourdhui = habitudes.filter((x) => x.validations.includes(jour)).length;

  return (
    <div className="page habitudes">
      <header className="page-entete">
        <h1>{h.titre}</h1>
        <button className="bouton bouton-principal" onClick={() => setEdition({})}>
          <Icone nom="plus" taille={16} /> {h.nouvelle}
        </button>
      </header>

      {habitudes.length === 0 ? (
        <div className="etat-vide carte">
          <Icone nom="habitudes" taille={36} />
          <h2>{h.vide}</h2>
          <p className="texte-doux">{h.videTexte}</p>
          <button className="bouton bouton-principal" onClick={() => setEdition({})}>
            <Icone nom="plus" taille={16} /> {h.nouvelle}
          </button>
        </div>
      ) : (
        <>
          <div className="barre-agenda">
            <p className="titre-periode">{h.aujourdhui(faitesAujourdhui, habitudes.length)}</p>
            <div className="navigation-dates">
              <button className="bouton-icone" title={h.semainePrecedente} aria-label={h.semainePrecedente} onClick={() => setLundi(ajouterJours(lundi, -7))}>
                <Icone nom="gauche" taille={16} />
              </button>
              <button className="bouton" onClick={() => setLundi(lundiActuel)} disabled={lundi === lundiActuel}>
                {h.cetteSemaine}
              </button>
              <button
                className="bouton-icone"
                title={h.semaineSuivante}
                aria-label={h.semaineSuivante}
                onClick={() => setLundi(ajouterJours(lundi, 7))}
                disabled={lundi >= lundiActuel}
              >
                <Icone nom="droite" taille={16} />
              </button>
              <span className="texte-doux">
                {h.semaineDu(formaterDateCourte(semaine[0], t.locale), formaterDateCourte(semaine[6], t.locale))}
              </span>
            </div>
          </div>

          <div className="carte tableau-habitudes">
            <div className="ligne-habitude entete-habitudes" aria-hidden="true">
              <span />
              {semaine.map((d, i) => (
                <span key={d} className={`jour-entete${d === jour ? " aujourdhui" : ""}`}>
                  {t.agenda.joursCourts[i]}
                  <small>{formaterJour(d, t.locale, { day: "numeric" })}</small>
                </span>
              ))}
              <span>{h.serie}</span>
              <span>{h.semaine}</span>
              <span>{h.mois}</span>
              <span />
            </div>
            {habitudes.map((x) => (
              <LigneHabitude
                key={x.id}
                habitude={x}
                semaine={semaine}
                jour={jour}
                ouvert={ouverts.has(x.id)}
                onBasculer={() =>
                  setOuverts((s) => {
                    const n = new Set(s);
                    if (n.has(x.id)) n.delete(x.id);
                    else n.add(x.id);
                    return n;
                  })
                }
                onCocher={(d) => cocher(x, d)}
                onModifier={() => setEdition({ habitude: x })}
                onSupprimer={() => setASupprimer(x)}
              />
            ))}
          </div>
          <p className="aide">{h.aideStats}</p>
        </>
      )}

      {edition && (
        <FormulaireHabitude
          habitude={edition.habitude}
          onFermer={() => setEdition(null)}
          onEnregistre={() => {
            setEdition(null);
            charger();
          }}
        />
      )}

      {aSupprimer && (
        <Confirmation
          titre={t.commun.supprimer}
          message={<p>{h.confirmerSuppression(aSupprimer.nom)}</p>}
          libelleConfirmer={t.commun.supprimer}
          danger
          onAnnuler={() => setASupprimer(null)}
          onConfirmer={async () => {
            const x = aSupprimer;
            setASupprimer(null);
            try {
              await api.supprimerHabitude(x.id);
            } catch (e) {
              notifier(messageErreur(e), "erreur");
            }
            charger();
          }}
        />
      )}
    </div>
  );
}

interface PropsLigne {
  habitude: Habitude;
  semaine: string[];
  jour: string;
  ouvert: boolean;
  onBasculer: () => void;
  onCocher: (date: string) => void;
  onModifier: () => void;
  onSupprimer: () => void;
}

function LigneHabitude({ habitude: x, semaine, jour, ouvert, onBasculer, onCocher, onModifier, onSupprimer }: PropsLigne) {
  const { t } = useApp();
  const h = t.habitudes;
  const s = x.stats;
  const duree = (n: number) => (s.unite === "jours" ? h.jours(n) : h.semaines(n));
  const faites = new Set(x.validations);

  return (
    <div className={`bloc-habitude${ouvert ? " ouvert" : ""}`}>
      <div className="ligne-habitude">
        <button className="habitude-nom" onClick={onBasculer} aria-expanded={ouvert} title={ouvert ? h.masquer : h.details}>
          <strong>{x.nom}</strong>
          <small className="texte-doux">
            {[h.frequence(x.jours_par_semaine), x.objectif].filter(Boolean).join(" · ")}
          </small>
        </button>
        {semaine.map((d) => (
          <CaseJour key={d} date={d} jour={jour} faite={faites.has(d)} onCocher={() => onCocher(d)} />
        ))}
        <span className="stat" title={`${h.record} : ${duree(s.meilleure_serie)}`}>
          <strong>{duree(s.serie_actuelle)}</strong>
          <small className="texte-doux">
            {h.record} {s.meilleure_serie}
          </small>
        </span>
        <span className="stat" title={h.surAttendus(s.faits_semaine, s.attendus_semaine)}>
          <strong>{s.taux_semaine ?? "–"} %</strong>
          <small className="texte-doux">{s.faits_semaine}/{s.attendus_semaine}</small>
        </span>
        <span className="stat" title={h.surAttendus(s.faits_mois, s.attendus_mois)}>
          <strong>{s.taux_mois ?? "–"} %</strong>
          <small className="texte-doux">{s.faits_mois}/{s.attendus_mois}</small>
        </span>
        <span className="habitude-actions">
          <button className="bouton-icone" title={t.commun.modifier} aria-label={t.commun.modifier} onClick={onModifier}>
            <Icone nom="crayon" taille={16} />
          </button>
          <button className="bouton-icone danger" title={t.commun.supprimer} aria-label={t.commun.supprimer} onClick={onSupprimer}>
            <Icone nom="corbeille" taille={16} />
          </button>
        </span>
      </div>
      {ouvert && <DetailHabitude habitude={x} jour={jour} onCocher={onCocher} />}
    </div>
  );
}

function CaseJour({ date, jour, faite, onCocher }: { date: string; jour: string; faite: boolean; onCocher: () => void }) {
  const { t } = useApp();
  const futur = date > jour;
  const libelle = `${formaterDateCourte(date, t.locale)} — ${futur ? t.habitudes.futur : t.habitudes.cocher}`;
  return (
    <button
      className={`case-habitude${faite ? " faite" : ""}${date === jour ? " aujourdhui" : ""}`}
      disabled={futur}
      onClick={onCocher}
      title={libelle}
      aria-label={libelle}
      aria-pressed={faite}
    >
      {faite && <Icone nom="coche" taille={15} />}
    </button>
  );
}

function DetailHabitude({ habitude: x, jour, onCocher }: { habitude: Habitude; jour: string; onCocher: (d: string) => void }) {
  const { t } = useApp();
  const h = t.habitudes;
  const s = x.stats;
  const faites = new Set(x.validations);
  const lundiActuel = debutSemaine(jour);
  const premierLundi = ajouterJours(lundiActuel, -7 * 15);
  const semaines = Array.from({ length: 16 }, (_, i) => ajouterJours(premierLundi, 7 * i));
  const historique = Array.from({ length: 8 }, (_, i) => {
    const debut = ajouterJours(lundiActuel, -7 * i);
    const jours = Array.from({ length: 7 }, (_, k) => ajouterJours(debut, k));
    return { debut, faits: jours.filter((d) => faites.has(d)).length };
  });

  return (
    <div className="detail-habitude">
      <section>
        <h3>{h.regularite}</h3>
        <div className="grille-regularite" role="grid">
          {semaines.map((lundi) => (
            <div key={lundi} className="colonne-regularite" role="row">
              {Array.from({ length: 7 }, (_, k) => {
                const d = ajouterJours(lundi, k);
                const futur = d > jour;
                return (
                  <button
                    key={d}
                    role="gridcell"
                    className={`point-regularite${faites.has(d) ? " fait" : ""}${futur ? " futur" : ""}${d === jour ? " aujourdhui" : ""}${d < x.depuis ? " avant" : ""}`}
                    disabled={futur}
                    title={formaterDateCourte(d, t.locale)}
                    aria-label={`${formaterDateCourte(d, t.locale)}${faites.has(d) ? " ✓" : ""}`}
                    onClick={() => onCocher(d)}
                  />
                );
              })}
            </div>
          ))}
        </div>
        <p className="aide">{h.regulariteAide}</p>
      </section>
      <section>
        <h3>{h.historique}</h3>
        <ul className="historique-habitude">
          {historique.map((w) => (
            <li key={w.debut}>
              <span className="texte-doux">{formaterDateCourte(w.debut, t.locale)}</span>
              <div className="barre-progression mini">
                <div style={{ width: `${Math.min(100, (w.faits / x.jours_par_semaine) * 100)}%` }} />
              </div>
              <span>
                {w.faits}/{x.jours_par_semaine}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="chiffres-habitude">
        <p>
          <strong>{h.record}</strong> : {s.unite === "jours" ? h.jours(s.meilleure_serie) : h.semaines(s.meilleure_serie)}
        </p>
        <p>{h.total(s.total)}</p>
        <p className="texte-doux">{h.depuis(formaterDateCourte(x.depuis, t.locale))}</p>
      </section>
    </div>
  );
}
