// Vue du mois (ex-page Agenda) : grille des jours avec leurs événements. Utilisée par la vue Semaine
// (bouton « Mois », V2.5 étape 8). Un clic sur un jour l'ouvre dans la Semaine ; un clic sur un
// événement ouvre son formulaire.
import { useMemo } from "react";
import { useApp } from "../contexte";
import { type Evenement } from "../lib/api";
import { grilleMois } from "../lib/dates";

export function horaire(e: Evenement, journee: string): string {
  if (!e.heure_debut) return journee;
  return e.heure_fin ? `${e.heure_debut} – ${e.heure_fin}` : e.heure_debut;
}

interface Props {
  date: string; // un jour du mois affiché
  jour: string; // aujourd'hui
  evenements: Evenement[];
  onChoisirJour: (d: string) => void;
  onOuvrir: (e: Evenement) => void;
}

export function GrilleMois({ date, jour, evenements, onChoisirJour, onOuvrir }: Props) {
  const { t } = useApp();
  const parJour = useMemo(() => {
    const m = new Map<string, Evenement[]>();
    for (const e of evenements) {
      const l = m.get(e.date) ?? [];
      l.push(e);
      m.set(e.date, l);
    }
    for (const l of m.values())
      l.sort((a, b) => (a.heure_debut ?? "").localeCompare(b.heure_debut ?? "") || a.id - b.id);
    return m;
  }, [evenements]);
  const moisCourant = date.slice(0, 7);
  return (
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
        ].join(" ");
        return (
          <div
            key={d}
            className={classes}
            onClick={() => onChoisirJour(d)}
          >
            <span className="numero-jour">{Number(d.slice(8))}</span>
            {liste.slice(0, 3).map((e) => (
              <button
                key={e.id}
                className="pastille-evenement"
                title={`${horaire(e, t.agenda.journee)} · ${e.titre}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onOuvrir(e);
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
  );
}
