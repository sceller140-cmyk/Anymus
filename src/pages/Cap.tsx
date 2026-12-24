// Vue Cap (V2.5, étape 8) : une carte par cap en cours (anneau de progression, frise des jalons,
// prochaines tâches, rituels liés et leur régularité sur quatre semaines), le bloc « Rituels » pour les
// rituels sans cap, les caps en pause, atteints ou abandonnés repliés en bas, et le détail d'un cap.
// Remplace les pages Objectifs et Habitudes.
import { useMemo, useState } from "react";
import { useApp } from "../contexte";
import { type Habitude, type Objectif, type Tache } from "../lib/api";
import { useDonnees } from "../magasin";
import { ajouterJours, debutSemaine, formaterDateCourte, formaterJour } from "../lib/dates";
import { CarteObjectif, objectifActif } from "../composants/CarteObjectif";
import { FormulaireObjectif } from "../composants/FormulaireObjectif";
import { FormulaireTache } from "../composants/FormulaireTache";
import { TableauRituels } from "../composants/TableauRituels";
import { Icone } from "../composants/Icone";
import { BoutonFocus } from "../composants/BoutonFocus";
import { useFocus } from "../focus";
import { dureeLisible } from "../lib/focus";

type Edition = { objectif?: Objectif; parent?: Objectif } | null;

/** Les tâches reliées au cap ou à l'un de ses jalons. */
function tachesDuCap(cap: Objectif, objectifs: Objectif[], taches: Tache[]): Tache[] {
  const ids = new Set([cap.id, ...objectifs.filter((o) => o.parent_id === cap.id).map((o) => o.id)]);
  return taches.filter((x) => x.objectif_id !== null && ids.has(x.objectif_id));
}

const jalonDepasse = (o: Objectif, jour: string) => o.type === "jalon" && !!o.date_fin && o.date_fin < jour && objectifActif(o);

export function Cap() {
  const { t } = useApp();
  const { objectifs, taches, habitudes, jour, recharger, supprimer, tacheEnregistree } = useDonnees();
  const c = t.cap;
  const [edition, setEdition] = useState<Edition>(null);
  const [nouvelleTache, setNouvelleTache] = useState<Objectif | null>(null);
  const [detail, setDetail] = useState<number | null>(null);

  const caps = objectifs.filter((o) => o.type === "cap");
  const enCours = caps.filter((o) => o.statut === "en_cours");
  const replies = caps.filter((o) => o.statut !== "en_cours");
  const idsCapsEnCours = new Set(enCours.map((o) => o.id));
  // Rituels du bloc « Rituels » : sans cap, ou dont le cap n'est pas affiché en carte (aucun ne disparaît).
  const rituelsLibres = habitudes.filter((h) => h.cap_id === null || !idsCapsEnCours.has(h.cap_id));
  const capDetail = detail !== null ? caps.find((o) => o.id === detail) : undefined;

  const formulaires = (
    <>
      {edition && (
        <FormulaireObjectif
          objectif={edition.objectif}
          parentInitial={edition.parent}
          objectifs={objectifs}
          onFermer={() => setEdition(null)}
          onEnregistre={() => {
            setEdition(null);
            recharger(["objectifs", "taches"]);
          }}
        />
      )}
      {nouvelleTache && (
        <FormulaireTache
          categories={[...new Set(taches.map((x) => x.categorie).filter(Boolean))]}
          objectifs={objectifs}
          objectifInitial={nouvelleTache.id}
          onFermer={() => setNouvelleTache(null)}
          onEnregistre={(maj) => {
            setNouvelleTache(null);
            tacheEnregistree(maj);
            recharger(["objectifs"]);
          }}
        />
      )}
    </>
  );

  if (capDetail) {
    return (
      <div className="page cap">
        <DetailCap
          cap={capDetail}
          onRetour={() => setDetail(null)}
          onEdition={setEdition}
          onNouvelleTache={setNouvelleTache}
          onSupprimer={(o) => {
            if (o.id === capDetail.id) setDetail(null);
            supprimer("objectif", o.id, o.titre);
          }}
        />
        {formulaires}
      </div>
    );
  }

  return (
    <div className="page cap">
      <header className="page-entete">
        <h1>{c.titre}</h1>
        <button className="bouton bouton-principal" onClick={() => setEdition({})}>
          <Icone nom="plus" taille={16} /> {t.objectifs.nouveau}
        </button>
      </header>

      {enCours.length > 3 && <p className="conseil-caps">{t.objectifs.tropDeCaps(enCours.length)}</p>}

      {enCours.length === 0 ? (
        <div className="etat-vide carte">
          <Icone nom="objectifs" taille={36} />
          <h2>{c.aucunCap}</h2>
          <p className="texte-doux">{c.aucunCapTexte}</p>
          <button className="bouton bouton-principal" onClick={() => setEdition({})}>
            <Icone nom="plus" taille={16} /> {t.objectifs.nouveau}
          </button>
        </div>
      ) : (
        <div className="cartes-caps">
          {enCours.map((o) => (
            <CarteCap
              key={o.id}
              cap={o}
              jalons={objectifs.filter((j) => j.parent_id === o.id)}
              taches={tachesDuCap(o, objectifs, taches)}
              rituels={habitudes.filter((h) => h.cap_id === o.id)}
              jour={jour}
              onOuvrir={() => setDetail(o.id)}
              onNouveauJalon={() => setEdition({ parent: o })}
            />
          ))}
        </div>
      )}

      <TableauRituels habitudes={rituelsLibres} titre={c.rituels} />

      {replies.length > 0 && (
        <details className="caps-replies">
          <summary>{c.replies(replies.length)}</summary>
          <ul className="liste-caps-replies">
            {replies.map((o) => (
              <li key={o.id}>
                <button className="lien-cap" onClick={() => setDetail(o.id)}>
                  <span className="titre-cap-replie">{o.titre}</span>
                  <span className={`etiquette statut-${o.statut}`}>{t.objectifs.statuts[o.statut]}</span>
                  <span className="texte-doux petit">{o.progression} %</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {formulaires}
    </div>
  );
}

function Anneau({ valeur, taille = 64 }: { valeur: number; taille?: number }) {
  const rayon = 26;
  const tour = 2 * Math.PI * rayon;
  return (
    <div className="anneau-cap" style={{ width: taille, height: taille }} role="img" aria-label={`${valeur} %`}>
      <svg viewBox="0 0 60 60" aria-hidden="true">
        <circle className="anneau-fond" cx="30" cy="30" r={rayon} />
        <circle className="anneau-plein" cx="30" cy="30" r={rayon} strokeDasharray={tour} strokeDashoffset={tour * (1 - valeur / 100)} />
      </svg>
      <span className="anneau-cap-chiffre">{valeur}</span>
    </div>
  );
}

interface PropsCarteCap {
  cap: Objectif;
  jalons: Objectif[];
  taches: Tache[];
  rituels: Habitude[];
  jour: string;
  onOuvrir: () => void;
  onNouveauJalon: () => void;
}

function CarteCap(p: PropsCarteCap) {
  const { t } = useApp();
  const { deplacerTache } = useDonnees();
  const c = t.cap;
  const prochaines = useMemo(
    () =>
      p.taches
        .filter((x) => x.statut !== "termine")
        .sort(
          (a, b) =>
            (a.jour_planifie ?? a.echeance ?? "9999").localeCompare(b.jour_planifie ?? b.echeance ?? "9999") ||
            a.position - b.position,
        )
        .slice(0, 3),
    [p.taches],
  );
  const jalons = [...p.jalons].sort((a, b) => (a.date_fin ?? "9999").localeCompare(b.date_fin ?? "9999"));
  const minutesFocus = useFocus().minutesCap(p.cap.id);

  return (
    <article className="carte carte-cap">
      <header className="carte-cap-entete">
        <div>
          <button className="carte-cap-titre" onClick={p.onOuvrir} title={c.ouvrir}>
            {p.cap.titre}
          </button>
          {minutesFocus > 0 && <p className="intitule focus-du-cap">{t.focus.total(dureeLisible(minutesFocus))}</p>}
        </div>
        <Anneau valeur={p.cap.progression} />
      </header>

      <section>
        <div className="sous-titre-ligne">
          <h3 className="intitule">{c.jalons}</h3>
          <button className="bouton-icone" onClick={p.onNouveauJalon} title={t.objectifs.nouveauJalon} aria-label={t.objectifs.nouveauJalon}>
            <Icone nom="plus" taille={14} />
          </button>
        </div>
        {jalons.length === 0 ? (
          <p className="texte-pale petit">{c.aucunJalon}</p>
        ) : (
          <ol className="frise-jalons">
            {jalons.map((j) => (
              <li
                key={j.id}
                className={`jalon-frise statut-${j.statut}${jalonDepasse(j, p.jour) ? " depasse" : ""}`}
                title={`${j.titre}${j.date_fin ? ` · ${formaterDateCourte(j.date_fin, t.locale)}` : ""} · ${t.objectifs.statuts[j.statut]}`}
              >
                <span className="jalon-point" aria-hidden="true" />
                <span className="jalon-date">{j.date_fin ? formaterJour(j.date_fin, t.locale, { day: "numeric", month: "short" }) : ""}</span>
                <span className="jalon-titre">{j.titre}</span>
                {jalonDepasse(j, p.jour) && <span className="point-urgent" aria-label={t.objectifs.jalonDepasse} />}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h3 className="intitule">{c.prochaines}</h3>
        {prochaines.length === 0 ? (
          <p className="texte-pale petit">{c.aucuneTache}</p>
        ) : (
          <ul className="liste-prochaines">
            {prochaines.map((x) => (
              <li key={x.id}>
                <button
                  className="case-ronde petite"
                  onClick={() => deplacerTache(x, "termine")}
                  aria-label={`${x.titre} — ${t.accueil.marquerTerminee}`}
                  title={t.accueil.marquerTerminee}
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path className="trace-coche" d="M3.5 8.5l3 3 6-7" />
                  </svg>
                </button>
                {x.priorite === "urgente" && <span className="point-urgent" aria-label={t.taches.priorites.urgente} />}
                <span className="ligne-titre">{x.titre}</span>
                {(x.jour_planifie ?? x.echeance) && (
                  <span className="texte-pale petit">{formaterDateCourte((x.jour_planifie ?? x.echeance)!, t.locale)}</span>
                )}
                <BoutonFocus tache={x} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {p.rituels.length > 0 && (
        <section>
          <h3 className="intitule">{c.rituelsLies}</h3>
          <ul className="rituels-lies">
            {p.rituels.map((h) => (
              <RegulariteQuatreSemaines key={h.id} habitude={h} jour={p.jour} />
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

/** Un rituel et ses 28 derniers jours (quatre semaines du lundi au dimanche). */
function RegulariteQuatreSemaines({ habitude: h, jour }: { habitude: Habitude; jour: string }) {
  const { t } = useApp();
  const faites = new Set(h.validations);
  const premier = ajouterJours(debutSemaine(jour), -21);
  const jours = Array.from({ length: 28 }, (_, i) => ajouterJours(premier, i));
  const total = jours.filter((d) => d <= jour && faites.has(d)).length;
  const serie = h.stats.unite === "jours" ? t.habitudes.jours(h.stats.serie_actuelle) : t.habitudes.semaines(h.stats.serie_actuelle);
  return (
    <li className="rituel-lie">
      <span className="rituel-lie-nom">{h.nom}</span>
      <span className="points-quatre-semaines" role="img" aria-label={`${t.cap.regularite4} : ${total}/28`}>
        {jours.map((d) => (
          <span key={d} className={`point-jour${faites.has(d) ? " fait" : ""}${d > jour ? " futur" : ""}`} />
        ))}
      </span>
      <span className="texte-pale petit">{serie}</span>
    </li>
  );
}

interface PropsDetail {
  cap: Objectif;
  onRetour: () => void;
  onEdition: (e: Edition) => void;
  onNouvelleTache: (o: Objectif) => void;
  onSupprimer: (o: Objectif) => void;
}

/** Détail d'un cap : modification, étapes, jalons, toutes les tâches liées et ses rituels. */
function DetailCap({ cap, onRetour, onEdition, onNouvelleTache, onSupprimer }: PropsDetail) {
  const { t } = useApp();
  const { objectifs, taches, habitudes, jour } = useDonnees();
  const [ouverts, setOuverts] = useState<Set<number>>(() => new Set([cap.id]));
  const jalons = objectifs
    .filter((o) => o.parent_id === cap.id)
    .sort((a, b) => (a.date_fin ?? "9999").localeCompare(b.date_fin ?? "9999"));
  const basculer = (id: number) =>
    setOuverts((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const carte = (o: Objectif) => (
    <CarteObjectif
      key={o.id}
      objectif={o}
      taches={taches.filter((x) => x.objectif_id === o.id)}
      sousObjectifs={objectifs.filter((x) => x.parent_id === o.id).length}
      depasse={jalonDepasse(o, jour)}
      ouvert={ouverts.has(o.id)}
      onBasculer={() => basculer(o.id)}
      onModifier={() => onEdition({ objectif: o })}
      onSousObjectif={() => onEdition({ parent: o })}
      onSupprimer={() => onSupprimer(o)}
      onNouvelleTache={() => onNouvelleTache(o)}
    />
  );

  return (
    <>
      <header className="page-entete">
        <button className="bouton bouton-lien retour" onClick={onRetour}>
          <Icone nom="gauche" taille={16} /> {t.cap.titre}
        </button>
      </header>
      <p className="intitule">{t.cap.detail}</p>
      {carte(cap)}
      <section className="detail-jalons">
        <div className="sous-titre-ligne">
          <h2>{t.cap.jalons}</h2>
          <button className="bouton" onClick={() => onEdition({ parent: cap })}>
            <Icone nom="plus" taille={16} /> {t.objectifs.nouveauJalon}
          </button>
        </div>
        {jalons.length === 0 ? <p className="texte-doux petit">{t.cap.aucunJalon}</p> : <div className="arbre-objectifs">{jalons.map(carte)}</div>}
      </section>
      <TableauRituels habitudes={habitudes.filter((h) => h.cap_id === cap.id)} titre={t.cap.rituelsDuCap} capInitial={cap.id} />
    </>
  );
}
