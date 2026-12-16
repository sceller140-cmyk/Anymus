// Accueil (Command Center) : vue d'ensemble de la journée.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "../contexte";
import { api, type Evenement, type Habitude, type Objectif, type PrioriteJour, type Tache } from "../lib/api";
import {
  aujourdhui,
  debutSemaine,
  formaterDateCourte,
  formaterDateLongue,
  heureDuJour,
  heureLocale,
  jourDepuisIso,
  numeroDuJour,
} from "../lib/dates";
import { estEnRetard } from "./Taches";
import { horaire } from "./Agenda";
import { periodeObjectif } from "./Objectifs";
import type { Page } from "../composants/BarreLaterale";
import { Icone } from "../composants/Icone";

export function Accueil({ onNaviguer }: { onNaviguer: (p: Page) => void }) {
  const { t, parametres, definirParametre, messageErreur, notifier } = useApp();
  const [maintenant, setMaintenant] = useState(() => new Date());
  const [taches, setTaches] = useState<Tache[] | null>(null);
  const [evenements, setEvenements] = useState<Evenement[]>([]);
  const [priorites, setPriorites] = useState<PrioriteJour[]>([]);
  const [objectifs, setObjectifs] = useState<Objectif[]>([]);
  const [habitudes, setHabitudes] = useState<Habitude[]>([]);
  const [editionObjectif, setEditionObjectif] = useState<string | null>(null);

  // L'horloge avance toutes les 15 s ; le jour change tout seul à minuit.
  useEffect(() => {
    const id = setInterval(() => setMaintenant(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const jour = aujourdhui();
  void maintenant;

  const charger = useCallback(async () => {
    try {
      const [ta, ev, pr, ob, ha] = await Promise.all([
        api.taches(),
        api.evenements(),
        api.priorites(jour),
        api.objectifs(),
        api.habitudes(jour),
      ]);
      setTaches(ta);
      setEvenements(ev);
      setPriorites(pr);
      setObjectifs(ob);
      setHabitudes(ha);
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }, [jour, messageErreur, notifier]);

  useEffect(() => {
    charger();
  }, [charger]);

  const tachesDuJour = useMemo(
    () =>
      (taches ?? [])
        .filter((x) => x.statut !== "termine" && (x.statut === "en_cours" || (!!x.echeance && x.echeance <= jour)))
        .sort((a, b) => (a.echeance ?? "9999").localeCompare(b.echeance ?? "9999")),
    [taches, jour],
  );

  const heure = heureLocale();
  const prochains = useMemo(
    () =>
      evenements
        .filter((e) => e.date > jour || (e.date === jour && (!e.heure_debut || (e.heure_fin ?? e.heure_debut) >= heure)))
        .slice(0, 5),
    [evenements, jour, heure],
  );

  const resume = useMemo(() => {
    const lundi = debutSemaine(jour);
    const finies = (taches ?? []).filter((x) => x.statut === "termine" && x.termine_le);
    const jours = finies.map((x) => jourDepuisIso(x.termine_le!));
    return {
      aujourdhui: jours.filter((d) => d === jour).length,
      semaine: jours.filter((d) => d >= lundi && d <= jour).length,
      total: (taches ?? []).filter((x) => x.statut === "termine").length,
      retard: (taches ?? []).filter((x) => estEnRetard(x, jour)).length,
    };
  }, [taches, jour]);

  // Progression : priorités remplies + tâches dont l'échéance est aujourd'hui.
  const progression = useMemo(() => {
    const prio = priorites.filter((p) => p.texte);
    const echeanceAujourdhui = (taches ?? []).filter((x) => x.echeance === jour);
    const total = prio.length + echeanceAujourdhui.length;
    const faits = prio.filter((p) => p.faite).length + echeanceAujourdhui.filter((x) => x.statut === "termine").length;
    return { faits, total, pourcent: total ? Math.round((faits / total) * 100) : 0 };
  }, [priorites, taches, jour]);

  async function enregistrerPriorite(p: PrioriteJour) {
    try {
      const maj = await api.definirPriorite(p);
      setPriorites((l) => l.map((x) => (x.rang === maj.rang ? maj : x)));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function terminer(x: Tache) {
    try {
      const maj = await api.deplacerTache(x.id, "termine");
      setTaches((l) => (l ?? []).map((y) => (y.id === maj.id ? maj : y)));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function cocherHabitude(h: Habitude) {
    const faite = !h.validations.includes(jour);
    try {
      await api.cocherHabitude(h.id, jour, faite);
      setHabitudes(await api.habitudes(jour));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  const importants = objectifs.filter((o) => o.important && (o.statut === "en_cours" || o.statut === "en_pause"));
  const habitudesFaites = habitudes.filter((h) => h.validations.includes(jour)).length;

  async function enregistrerObjectif() {
    if (editionObjectif === null) return;
    if (await definirParametre("objectif_long_terme", editionObjectif)) setEditionObjectif(null);
  }

  const prenom = parametres.prenom ?? "";
  const salutation = heureDuJour() >= 18 ? t.accueil.bonsoir(prenom) : t.accueil.bonjour(prenom);
  const citation = t.citations[numeroDuJour(jour) % t.citations.length];
  const objectif = parametres.objectif_long_terme ?? "";

  if (!taches) return <p className="vide">{t.commun.chargement}</p>;

  return (
    <div className="page accueil">
      <header className="accueil-entete">
        <div>
          <p className="texte-doux date-du-jour">{formaterDateLongue(jour, t.locale)}</p>
          <h1>
            {prenom && salutation.endsWith(prenom) ? (
              <>
                {salutation.slice(0, -prenom.length)}
                <em>{prenom}</em>
              </>
            ) : (
              salutation
            )}
          </h1>
        </div>
        <p className="horloge">{heure}</p>
      </header>

      <div className="grille-accueil">
        <section className="carte priorites">
          <h2>{t.accueil.priorites}</h2>
          <ol className="liste-priorites">
            {priorites.map((p) => (
              <LignePriorite key={`${p.date}-${p.rang}`} priorite={p} onEnregistrer={enregistrerPriorite} />
            ))}
          </ol>
        </section>

        <section className="carte progression">
          <h2>{t.accueil.progression}</h2>
          {progression.total === 0 ? (
            <p className="texte-doux">{t.accueil.progressionVide}</p>
          ) : (
            <>
              <p className="grand-chiffre">{progression.pourcent} %</p>
              <div className="barre-progression" role="progressbar" aria-valuenow={progression.pourcent} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${progression.pourcent}%` }} />
              </div>
              <p className="texte-doux">{t.accueil.progressionDetail(progression.faits, progression.total)}</p>
            </>
          )}
          <p className="aide">{t.accueil.progressionAide}</p>
        </section>

        <section className="carte habitudes-du-jour">
          <div className="carte-entete">
            <h2>{t.accueil.habitudesDuJour}</h2>
            {habitudes.length > 0 && <span className="texte-doux">{t.accueil.habitudesFaites(habitudesFaites, habitudes.length)}</span>}
            <button className="bouton bouton-lien" onClick={() => onNaviguer("habitudes")}>
              {t.accueil.voirHabitudes}
            </button>
          </div>
          {habitudes.length === 0 ? (
            <p className="texte-doux">{t.accueil.aucuneHabitude}</p>
          ) : (
            <ul className="liste-simple">
              {habitudes.map((h) => {
                const faite = h.validations.includes(jour);
                return (
                  <li key={h.id} className={faite ? "terminee" : ""}>
                    <button
                      className={`case-ronde${faite ? " cochee" : ""}`}
                      title={t.habitudes.cocher}
                      aria-label={`${h.nom} — ${t.habitudes.cocher}`}
                      aria-pressed={faite}
                      onClick={() => cocherHabitude(h)}
                    >
                      <Icone nom="coche" taille={14} />
                    </button>
                    <span className="ligne-titre">{h.nom}</span>
                    {h.stats.serie_actuelle > 0 && (
                      <span className="etiquette">
                        {t.habitudes.serie} :{" "}
                        {h.stats.unite === "jours" ? t.habitudes.jours(h.stats.serie_actuelle) : t.habitudes.semaines(h.stats.serie_actuelle)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="carte objectifs-importants">
          <div className="carte-entete">
            <h2>{t.accueil.objectifsImportants}</h2>
            <button className="bouton bouton-lien" onClick={() => onNaviguer("objectifs")}>
              {t.accueil.voirObjectifs}
            </button>
          </div>
          {importants.length === 0 ? (
            <p className="texte-doux">{t.accueil.aucunObjectifImportant}</p>
          ) : (
            <ul className="liste-objectifs-accueil">
              {importants.map((o) => (
                <li key={o.id}>
                  <div className="objectif-titre-ligne">
                    <span className="ligne-titre">{o.titre}</span>
                    <span className="etiquette etiquette-niveau">{t.objectifs.niveaux[o.niveau]}</span>
                    <strong className="pourcent">{o.progression} %</strong>
                  </div>
                  <div className="barre-progression" role="progressbar" aria-valuenow={o.progression} aria-valuemin={0} aria-valuemax={100}>
                    <div style={{ width: `${o.progression}%` }} />
                  </div>
                  {periodeObjectif(o, t) && <small className="texte-doux">{periodeObjectif(o, t)}</small>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="carte citation">
          <h2>{t.accueil.motivation}</h2>
          <blockquote>{citation}</blockquote>
        </section>

        <section className="carte objectif">
          <div className="carte-entete">
            <h2>{t.accueil.objectif}</h2>
            {parametres.objectif_long_terme_demo === "1" && <span className="etiquette demo">{t.commun.exemple}</span>}
            {editionObjectif === null && (
              <button className="bouton bouton-lien" onClick={() => setEditionObjectif(objectif)}>
                {t.commun.modifier}
              </button>
            )}
          </div>
          {editionObjectif === null ? (
            <p className={objectif ? "objectif-texte" : "texte-doux"}>{objectif || t.accueil.objectifVide}</p>
          ) : (
            <div className="formulaire">
              <textarea autoFocus rows={3} maxLength={500} value={editionObjectif} onChange={(e) => setEditionObjectif(e.target.value)} />
              <div className="actions-ligne">
                <button className="bouton" onClick={() => setEditionObjectif(null)}>
                  {t.commun.annuler}
                </button>
                <button className="bouton bouton-principal" onClick={enregistrerObjectif}>
                  {t.commun.enregistrer}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="carte taches-du-jour">
          <div className="carte-entete">
            <h2>{t.accueil.tachesDuJour}</h2>
            <button className="bouton bouton-lien" onClick={() => onNaviguer("taches")}>
              {t.accueil.voirTaches}
            </button>
          </div>
          <p className="aide">{t.accueil.tachesDuJourAide}</p>
          {tachesDuJour.length === 0 ? (
            <p className="texte-doux">{t.accueil.aucuneTache}</p>
          ) : (
            <ul className="liste-simple">
              {tachesDuJour.slice(0, 8).map((x) => (
                <li key={x.id}>
                  <button className="case-ronde" title={t.accueil.marquerTerminee} aria-label={t.accueil.marquerTerminee} onClick={() => terminer(x)}>
                    <Icone nom="coche" taille={14} />
                  </button>
                  <span className="ligne-titre">{x.titre}</span>
                  <span className={`pastille pastille-${x.priorite}`}>{t.taches.priorites[x.priorite]}</span>
                  {x.echeance && (
                    <span className={`echeance${estEnRetard(x, jour) ? " en-retard" : ""}`}>
                      {formaterDateCourte(x.echeance, t.locale)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="carte evenements">
          <div className="carte-entete">
            <h2>{t.accueil.evenements}</h2>
            <button className="bouton bouton-lien" onClick={() => onNaviguer("agenda")}>
              {t.accueil.voirAgenda}
            </button>
          </div>
          {prochains.length === 0 ? (
            <p className="texte-doux">{t.accueil.aucunEvenement}</p>
          ) : (
            <ul className="liste-simple">
              {prochains.map((e) => (
                <li key={e.id}>
                  <span className="date-evenement">
                    {e.date === jour ? t.accueil.aujourdhui : formaterDateCourte(e.date, t.locale)}
                  </span>
                  <span className="ligne-titre">{e.titre}</span>
                  <span className="texte-doux">{horaire(e, t.agenda.journee)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="carte resume">
          <h2>{t.accueil.resume}</h2>
          <div className="chiffres">
            <div>
              <p className="grand-chiffre">{resume.aujourdhui}</p>
              <p className="texte-doux">{t.accueil.aujourdhui}</p>
            </div>
            <div>
              <p className="grand-chiffre">{resume.semaine}</p>
              <p className="texte-doux">{t.accueil.semaine}</p>
            </div>
            <div>
              <p className="grand-chiffre">{resume.total}</p>
              <p className="texte-doux">{t.accueil.total}</p>
            </div>
            <div>
              <p className={`grand-chiffre${resume.retard ? " alerte" : ""}`}>{resume.retard}</p>
              <p className="texte-doux">{t.accueil.enRetard}</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function LignePriorite({ priorite, onEnregistrer }: { priorite: PrioriteJour; onEnregistrer: (p: PrioriteJour) => void }) {
  const { t } = useApp();
  const [texte, setTexte] = useState(priorite.texte);
  useEffect(() => setTexte(priorite.texte), [priorite.texte]);

  const valider = () => {
    if (texte.trim() !== priorite.texte) onEnregistrer({ ...priorite, texte, faite: texte.trim() ? priorite.faite : false });
  };

  return (
    <li className={priorite.faite ? "faite" : ""}>
      <input
        type="checkbox"
        checked={priorite.faite}
        disabled={!priorite.texte}
        onChange={(e) => onEnregistrer({ ...priorite, faite: e.target.checked })}
        aria-label={t.accueil.prioriteVide(priorite.rang)}
      />
      <input
        className="champ-discret"
        value={texte}
        maxLength={200}
        placeholder={t.accueil.prioriteVide(priorite.rang)}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={valider}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </li>
  );
}
