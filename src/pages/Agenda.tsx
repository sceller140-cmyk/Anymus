// Agenda : vue du jour et vue du mois, avec navigation entre les dates.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "../contexte";
import { api, type Evenement } from "../lib/api";
import {
  ajouterJours,
  ajouterMois,
  aujourdhui,
  formaterDateLongue,
  formaterMois,
  grilleMois,
} from "../lib/dates";
import { FormulaireEvenement } from "../composants/FormulaireEvenement";
import { Confirmation } from "../composants/Modale";
import { Icone } from "../composants/Icone";

type Vue = "jour" | "mois";

export function horaire(e: Evenement, journee: string): string {
  if (!e.heure_debut) return journee;
  return e.heure_fin ? `${e.heure_debut} – ${e.heure_fin}` : e.heure_debut;
}

export function Agenda() {
  const { t, messageErreur, notifier } = useApp();
  const [evenements, setEvenements] = useState<Evenement[] | null>(null);
  const [vue, setVue] = useState<Vue>("mois");
  const [date, setDate] = useState(aujourdhui());
  const [edition, setEdition] = useState<{ evenement?: Evenement; date: string } | null>(null);
  const [aSupprimer, setASupprimer] = useState<Evenement | null>(null);
  const jour = aujourdhui();

  const charger = useCallback(async () => {
    try {
      setEvenements(await api.evenements());
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }, [messageErreur, notifier]);

  useEffect(() => {
    charger();
  }, [charger]);

  const parJour = useMemo(() => {
    const m = new Map<string, Evenement[]>();
    for (const e of evenements ?? []) {
      const l = m.get(e.date) ?? [];
      l.push(e);
      m.set(e.date, l);
    }
    for (const l of m.values())
      l.sort((a, b) => (a.heure_debut ?? "").localeCompare(b.heure_debut ?? "") || a.id - b.id);
    return m;
  }, [evenements]);

  function naviguer(sens: -1 | 1) {
    setDate((d) => (vue === "jour" ? ajouterJours(d, sens) : ajouterMois(d, sens)));
  }

  async function supprimer(e: Evenement) {
    setASupprimer(null);
    setEdition(null);
    try {
      await api.supprimerEvenement(e.id);
      setEvenements((l) => (l ?? []).filter((x) => x.id !== e.id));
    } catch (err) {
      notifier(messageErreur(err), "erreur");
    }
  }

  if (!evenements) return <p className="vide">{t.commun.chargement}</p>;

  const moisCourant = date.slice(0, 7);
  const duJour = parJour.get(date) ?? [];

  return (
    <div className="page">
      <header className="page-entete">
        <h1>{t.agenda.titre}</h1>
        <button className="bouton bouton-principal" onClick={() => setEdition({ date })}>
          <Icone nom="plus" taille={16} /> {t.agenda.nouvel}
        </button>
      </header>

      <div className="barre-agenda">
        <div className="segments" role="tablist">
          {(["jour", "mois"] as Vue[]).map((v) => (
            <button key={v} role="tab" aria-selected={vue === v} className={vue === v ? "actif" : ""} onClick={() => setVue(v)}>
              {t.agenda[v]}
            </button>
          ))}
        </div>
        <div className="navigation-dates">
          <button className="bouton-icone" onClick={() => naviguer(-1)} title={t.agenda.precedent} aria-label={t.agenda.precedent}>
            <Icone nom="gauche" />
          </button>
          <button className="bouton" onClick={() => setDate(jour)}>
            {t.agenda.aujourdhui}
          </button>
          <button className="bouton-icone" onClick={() => naviguer(1)} title={t.agenda.suivant} aria-label={t.agenda.suivant}>
            <Icone nom="droite" />
          </button>
        </div>
        <h2 className="titre-periode">{vue === "jour" ? formaterDateLongue(date, t.locale) : formaterMois(date, t.locale)}</h2>
      </div>

      {vue === "jour" ? (
        <div className="carte vue-jour">
          {duJour.length === 0 ? (
            <div className="vide">
              <p>{t.agenda.aucunCeJour}</p>
              <button className="bouton" onClick={() => setEdition({ date })}>
                <Icone nom="plus" taille={16} /> {t.agenda.nouvel}
              </button>
            </div>
          ) : (
            <ul className="liste-evenements">
              {duJour.map((e) => (
                <li key={e.id} className="evenement-ligne">
                  <span className="evenement-heure">{horaire(e, t.agenda.journee)}</span>
                  <button className="evenement-contenu" onClick={() => setEdition({ evenement: e, date: e.date })}>
                    <strong>{e.titre}</strong>
                    {e.demo && <span className="etiquette demo">{t.commun.exemple}</span>}
                    {e.description && <span className="texte-doux">{e.description}</span>}
                  </button>
                  <button
                    className="bouton-icone danger"
                    title={t.commun.supprimer}
                    aria-label={t.commun.supprimer}
                    onClick={() => setASupprimer(e)}
                  >
                    <Icone nom="corbeille" taille={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="grille-mois">
          {t.agenda.joursCourts.map((j) => (
            <div key={j} className="grille-entete">
              {j}
            </div>
          ))}
          {grilleMois(date).map((d) => {
            const liste = parJour.get(d) ?? [];
            const classes = [
              "case-jour",
              d.slice(0, 7) !== moisCourant ? "hors-mois" : "",
              d === jour ? "aujourdhui" : "",
              d === date ? "choisi" : "",
            ].join(" ");
            return (
              <div
                key={d}
                className={classes}
                onClick={() => {
                  setDate(d);
                  setVue("jour");
                }}
              >
                <span className="numero-jour">{Number(d.slice(8))}</span>
                {liste.slice(0, 3).map((e) => (
                  <button
                    key={e.id}
                    className="pastille-evenement"
                    title={`${horaire(e, t.agenda.journee)} · ${e.titre}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setEdition({ evenement: e, date: e.date });
                    }}
                  >
                    {e.heure_debut && <span className="texte-doux">{e.heure_debut}</span>} {e.titre}
                  </button>
                ))}
                {liste.length > 3 && <span className="plus-evenements">{t.agenda.plus(liste.length - 3)}</span>}
              </div>
            );
          })}
        </div>
      )}

      {edition && (
        <FormulaireEvenement
          evenement={edition.evenement}
          dateInitiale={edition.date}
          onFermer={() => setEdition(null)}
          onSupprimer={(e) => setASupprimer(e)}
          onEnregistre={(maj) => {
            setEdition(null);
            setEvenements((l) => {
              const liste = l ?? [];
              return liste.some((x) => x.id === maj.id) ? liste.map((x) => (x.id === maj.id ? maj : x)) : [...liste, maj];
            });
          }}
        />
      )}

      {aSupprimer && (
        <Confirmation
          titre={t.commun.supprimer}
          message={<p>{t.agenda.confirmerSuppression(aSupprimer.titre)}</p>}
          libelleConfirmer={t.commun.supprimer}
          danger
          onAnnuler={() => setASupprimer(null)}
          onConfirmer={() => supprimer(aSupprimer)}
        />
      )}
    </div>
  );
}
