// Vue Jour (V2.5, étape 5) : répond à « qu'est-ce qui compte aujourd'hui ? ».
// De haut en bas : en-tête (date, salutation, intention, anneau du jour), les trois, rituels du jour,
// fil horaire, puis « Ensuite » et « Demain ». Rituel du matin à la première ouverture de la journée,
// clôture du soir à partir de 18 h.
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../contexte";
import type { Evenement, Habitude, Tache } from "../lib/api";
import { useDonnees } from "../magasin";
import { ajouterJours, formaterDateCourte, formaterDateLongue, heureDuJour, heureLocale } from "../lib/dates";
import type { Vue } from "../navigation";
import { useFocus } from "../focus";
import { courbeStandard, moinsDAnimations } from "../lib/mouvement";
import { dureeLisible } from "../lib/focus";
import { BoutonFocus } from "../composants/BoutonFocus";
import { Icone } from "../composants/Icone";
import { FormulaireTache } from "../composants/FormulaireTache";
import { RituelMatin, RituelSoir } from "../composants/RituelsJournee";

const enMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const enHeure = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Une tâche « en retard » : pas terminée, et échéance ou jour prévu dépassé. */
export function tacheEnRetard(x: Tache, jour: string): boolean {
  return x.statut !== "termine" && ((!!x.echeance && x.echeance < jour) || (!!x.jour_planifie && x.jour_planifie < jour));
}

/**
 * Nombre qui glisse jusqu'à sa nouvelle valeur, à la hausse comme à la baisse : lent au départ,
 * rapide au milieu, doux à l'arrivée (courbe standard de Material Design, 600 ms).
 * L'anneau suit le même nombre, donc il bouge en même temps. Sans animation si le réglage le demande.
 */
function useCompteur(cible: number, duree = 600): number {
  const [valeur, setValeur] = useState(cible);
  const depart = useRef(cible);
  useEffect(() => {
    const de = depart.current;
    if (de === cible || moinsDAnimations()) {
      depart.current = cible;
      setValeur(cible);
      return;
    }
    const debut = performance.now();
    let id = 0;
    const pas = (t: number) => {
      const p = Math.min(1, (t - debut) / duree);
      const v = de + (cible - de) * courbeStandard(p);
      depart.current = v;
      setValeur(v);
      if (p < 1) id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [cible, duree]);
  return valeur;
}

export function Accueil({ onNaviguer }: { onNaviguer: (v: Vue) => void }) {
  const { t, parametres } = useApp();
  const { taches, evenements, habitudes, objectifs, journee, jour, deplacerTache, planifierTache, cocherHabitude, tacheEnregistree, supprimer } =
    useDonnees();
  const a = t.accueil;
  const [maintenant, setMaintenant] = useState(() => new Date());
  const [choixOuvert, setChoixOuvert] = useState(false);
  const [nouvelle, setNouvelle] = useState(false);
  const [edition, setEdition] = useState<Tache | null>(null);
  const [soir, setSoir] = useState(false);
  const [matinFerme, setMatinFerme] = useState(false);

  // L'horloge avance toutes les 15 s (le jour, lui, vient du magasin et change à minuit).
  useEffect(() => {
    const id = setInterval(() => setMaintenant(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const heure = heureLocale(maintenant);
  const minutesMaintenant = enMinutes(heure);

  const duJour = useMemo(() => taches.filter((x) => x.jour_planifie === jour), [taches, jour]);
  const lesTrois = useMemo(
    () => duJour.filter((x) => x.rang_du_jour).sort((x, y) => (x.rang_du_jour ?? 0) - (y.rang_du_jour ?? 0)).slice(0, 3),
    [duJour],
  );
  const autres = useMemo(
    () => duJour.filter((x) => !x.rang_du_jour && x.statut !== "termine").sort((x, y) => (x.heure_debut ?? "99").localeCompare(y.heure_debut ?? "99")),
    [duJour],
  );
  const faites = duJour.filter((x) => x.statut === "termine").length;
  const pourcent = duJour.length ? Math.round((faites / duJour.length) * 100) : 0;
  const pourcentAffiche = useCompteur(pourcent);

  const prenom = parametres.prenom ?? "";
  const salutation = heureDuJour(maintenant) >= 18 ? a.bonsoir(prenom) : a.bonjour(prenom);
  const rangLibre = [1, 2, 3].find((r) => !lesTrois.some((x) => x.rang_du_jour === r));
  const journeeChargee = journee.date === jour;
  const matinOuvert = journeeChargee && !journee.matin_fait_le && !matinFerme;
  const categories = useMemo(() => [...new Set(taches.map((x) => x.categorie).filter(Boolean))], [taches]);

  const cocher = (x: Tache) => deplacerTache(x, x.statut === "termine" ? "a_faire" : "termine");

  return (
    <div className="page vue-jour">
      <EnTete
        date={formaterDateLongue(jour, t.locale)}
        salutation={salutation}
        prenom={prenom}
        pourcent={pourcentAffiche}
        resume={a.anneau(faites, duJour.length)}
        soirPossible={heureDuJour(maintenant) >= 18}
        soirFait={!!journee.soir_fait_le}
        onSoir={() => setSoir(true)}
      />

      <section className="bloc-jour les-trois" aria-labelledby="titre-les-trois">
        <h2 id="titre-les-trois" className="intitule">{a.lesTrois}</h2>
        <ol className="liste-trois">
          {lesTrois.map((x) => (
            <LigneTache
              key={x.id}
              tache={x}
              jour={jour}
              grande
              onCocher={() => cocher(x)}
              onOuvrir={() => setEdition(x)}
              onRetirer={() => planifierTache(x, jour, null)}
            />
          ))}
          {rangLibre && (
            <li className="ligne-choisir">
              <button className="choisir-priorite" onClick={() => setChoixOuvert((v) => !v)} aria-expanded={choixOuvert}>
                <span className="case-ronde case-vide" aria-hidden="true" />
                {a.choisirPriorite}
              </button>
              {choixOuvert && (
                <ChoixPriorite
                  taches={taches}
                  jour={jour}
                  onChoisir={(x) => {
                    planifierTache(x, jour, rangLibre);
                    setChoixOuvert(false);
                  }}
                  onNouvelle={() => {
                    setChoixOuvert(false);
                    setNouvelle(true);
                  }}
                  onFermer={() => setChoixOuvert(false)}
                />
              )}
            </li>
          )}
        </ol>
        {autres.length > 0 && (
          <>
            <h3 className="intitule petit-intitule">{a.autres}</h3>
            <ul className="liste-autres">
              {autres.map((x) => (
                <LigneTache key={x.id} tache={x} jour={jour} onCocher={() => cocher(x)} onOuvrir={() => setEdition(x)} />
              ))}
            </ul>
          </>
        )}
        <button className="bouton bouton-lien" onClick={() => setNouvelle(true)}>
          <Icone nom="plus" taille={14} /> {a.nouvelleTache}
        </button>
      </section>

      <RituelsDuJour habitudes={habitudes} jour={jour} onCocher={(h) => cocherHabitude(h, jour)} onVoir={() => onNaviguer("cap")} />

      <FilDuJour
        evenements={evenements.filter((e) => e.date === jour)}
        taches={duJour}
        maintenant={minutesMaintenant}
        heure={heure}
        onOuvrirTache={setEdition}
      />

      <div className="cartes-bas">
        <Ensuite evenements={evenements} taches={duJour} jour={jour} maintenant={minutesMaintenant} />
        <Demain evenements={evenements} taches={taches} jour={jour} onVoir={() => onNaviguer("semaine")} />
      </div>

      {(nouvelle || edition) && (
        <FormulaireTache
          tache={edition ?? undefined}
          jourInitial={jour}
          categories={categories}
          objectifs={objectifs}
          onFermer={() => {
            setNouvelle(false);
            setEdition(null);
          }}
          onEnregistre={(maj) => {
            setNouvelle(false);
            setEdition(null);
            tacheEnregistree(maj);
          }}
          onSupprimer={(x) => {
            setEdition(null);
            supprimer("tache", x.id, x.titre);
          }}
        />
      )}

      {matinOuvert && <RituelMatin onFermer={() => setMatinFerme(true)} />}
      {soir && <RituelSoir onFermer={() => setSoir(false)} />}
    </div>
  );
}

// ---------- En-tête ----------

function EnTete(p: {
  date: string;
  salutation: string;
  prenom: string;
  pourcent: number;
  resume: string;
  soirPossible: boolean;
  soirFait: boolean;
  onSoir: () => void;
}) {
  const { t } = useApp();
  const { journee, definirIntention } = useDonnees();
  const [edite, setEdite] = useState(false);
  const [texte, setTexte] = useState(journee.intention);
  const focusJour = useFocus().totaux.jour_min;
  useEffect(() => setTexte(journee.intention), [journee.intention]);

  const valider = () => {
    setEdite(false);
    if (texte.trim() !== journee.intention) definirIntention(texte);
  };
  const avecPrenom = p.prenom && p.salutation.endsWith(p.prenom);
  const rayon = 34;
  const tour = 2 * Math.PI * rayon;

  return (
    <header className="vue-jour-entete zone-aujourdhui">
      <div className="vue-jour-entete-texte">
        <p className="intitule date-du-jour">{p.date}</p>
        <h1>
          {avecPrenom ? (
            <>
              {p.salutation.slice(0, -p.prenom.length)}
              <em>{p.prenom}</em>
            </>
          ) : (
            p.salutation
          )}
        </h1>
        {edite ? (
          <input
            className="champ-intention"
            autoFocus
            value={texte}
            maxLength={300}
            placeholder={t.accueil.intentionVide}
            aria-label={t.accueil.intentionAide}
            onChange={(e) => setTexte(e.target.value)}
            onBlur={valider}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") {
                setTexte(journee.intention);
                setEdite(false);
              }
            }}
          />
        ) : (
          <button className={`intention${journee.intention ? "" : " sans-intention"}`} onClick={() => setEdite(true)} title={t.accueil.intentionAide}>
            {journee.intention || t.accueil.intentionVide}
          </button>
        )}
        {focusJour > 0 && <p className="intitule focus-du-jour">{t.focus.aujourdhui(dureeLisible(focusJour))}</p>}
        {p.soirPossible &&
          (p.soirFait ? (
            <p className="intitule soir-fait">{t.accueil.journeeCloturee}</p>
          ) : (
            <button className="bouton bouton-discret bouton-soir" onClick={p.onSoir}>
              {t.accueil.cloturer}
            </button>
          ))}
      </div>
      <div className="anneau-jour" role="img" aria-label={p.resume} title={p.resume}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle className="anneau-fond" cx="40" cy="40" r={rayon} />
          <circle
            className="anneau-plein"
            cx="40"
            cy="40"
            r={rayon}
            strokeDasharray={tour}
            strokeDashoffset={tour * (1 - p.pourcent / 100)}
          />
        </svg>
        <span className="anneau-chiffre">
          {Math.round(p.pourcent)}
          <small>%</small>
        </span>
      </div>
    </header>
  );
}

// ---------- Tâches ----------

function LigneTache(p: {
  tache: Tache;
  jour: string;
  grande?: boolean;
  onCocher: () => void;
  onOuvrir: () => void;
  onRetirer?: () => void;
}) {
  const { t } = useApp();
  const x = p.tache;
  const faite = x.statut === "termine";
  const minutesFocus = useFocus().minutesTache(x.id);
  return (
    <li className={`ligne-tache${faite ? " faite" : ""}${p.grande ? " grande" : ""}`}>
      <button
        className={`case-ronde${faite ? " cochee" : ""}`}
        onClick={p.onCocher}
        aria-pressed={faite}
        aria-label={`${x.titre} — ${t.accueil.marquerTerminee}`}
        title={t.accueil.marquerTerminee}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path className="trace-coche" d="M3.5 8.5l3 3 6-7" />
        </svg>
      </button>
      <button className="ligne-titre titre-tache" onClick={p.onOuvrir}>
        {x.priorite === "urgente" && !faite && <span className="point-urgent" aria-label={t.taches.priorites.urgente} />}
        <span className="texte-barrable">
          <span className="trait-barre">{x.titre}</span>
        </span>
      </button>
      {x.heure_debut && <span className="horaire-tache">{x.heure_fin ? `${x.heure_debut} – ${x.heure_fin}` : x.heure_debut}</span>}
      {minutesFocus > 0 && <span className="focus-total" title={t.focus.total(dureeLisible(minutesFocus))}>{dureeLisible(minutesFocus)}</span>}
      <BoutonFocus tache={x} />
      {p.onRetirer && (
        <button className="bouton-icone retirer" onClick={p.onRetirer} title={t.accueil.retirerDesTrois} aria-label={t.accueil.retirerDesTrois}>
          ×
        </button>
      )}
    </li>
  );
}

function ChoixPriorite(p: {
  taches: Tache[];
  jour: string;
  onChoisir: (x: Tache) => void;
  onNouvelle: () => void;
  onFermer: () => void;
}) {
  const { t } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && p.onFermer();
    const clic = (e: MouseEvent) => ref.current && !ref.current.parentElement?.contains(e.target as Node) && p.onFermer();
    window.addEventListener("keydown", touche);
    window.addEventListener("mousedown", clic);
    return () => {
      window.removeEventListener("keydown", touche);
      window.removeEventListener("mousedown", clic);
    };
  }, [p]);

  // Tâches à faire qui ne sont pas déjà parmi les trois d'aujourd'hui : prévues aujourd'hui, puis en retard, puis le reste.
  const candidates = p.taches
    .filter((x) => x.statut !== "termine" && !(x.jour_planifie === p.jour && x.rang_du_jour))
    .map((x) => ({ x, poids: x.jour_planifie === p.jour ? 0 : tacheEnRetard(x, p.jour) ? 1 : 2 }))
    .sort((u, v) => u.poids - v.poids || (u.x.echeance ?? "9999").localeCompare(v.x.echeance ?? "9999"));

  return (
    <div className="choix-priorite carte" ref={ref} role="listbox" aria-label={t.accueil.choisirPriorite}>
      {candidates.length === 0 && <p className="texte-doux">{t.accueil.aucuneTacheAFaire}</p>}
      {candidates.slice(0, 12).map(({ x, poids }) => (
        <button key={x.id} role="option" aria-selected={false} className="choix-ligne" onClick={() => p.onChoisir(x)}>
          <span className="ligne-titre">{x.titre}</span>
          <span className={`etiquette${poids === 1 ? " en-retard" : ""}`}>
            {poids === 0 ? t.accueil.prevueAujourdhui : poids === 1 ? t.accueil.enRetard : x.echeance ? formaterDateCourte(x.echeance, t.locale) : t.taches.colonnes[x.statut]}
          </span>
        </button>
      ))}
      <button className="choix-ligne choix-nouvelle" onClick={p.onNouvelle}>
        <Icone nom="plus" taille={14} /> {t.accueil.nouvelleTache}
      </button>
    </div>
  );
}

// ---------- Rituels ----------

function RituelsDuJour(p: { habitudes: Habitude[]; jour: string; onCocher: (h: Habitude) => void; onVoir: () => void }) {
  const { t } = useApp();
  const faits = p.habitudes.filter((h) => h.validations.includes(p.jour)).length;
  return (
    <section className="bloc-jour rituels-jour" aria-labelledby="titre-rituels">
      <div className="bloc-entete">
        <h2 id="titre-rituels" className="intitule">{t.accueil.rituels}</h2>
        {p.habitudes.length > 0 && <span className="intitule compteur-rituels">{t.accueil.rituelsFaits(faits, p.habitudes.length)}</span>}
        <button className="bouton bouton-lien pousse-droite" onClick={p.onVoir}>
          {t.accueil.voirRituels}
        </button>
      </div>
      {p.habitudes.length === 0 ? (
        <p className="texte-doux">{t.accueil.aucunRituel}</p>
      ) : (
        <ul className="liste-rituels">
          {p.habitudes.map((h) => {
            const fait = h.validations.includes(p.jour);
            const serie = h.stats.serie_actuelle;
            return (
              <li key={h.id}>
                <button
                  className={`rituel${fait ? " fait" : ""}`}
                  onClick={() => p.onCocher(h)}
                  aria-pressed={fait}
                  aria-label={`${h.nom} — ${t.habitudes.cocher}`}
                  title={h.objectif || h.nom}
                >
                  <span className="rituel-anneau" aria-hidden="true">
                    <Icone nom="coche" taille={13} />
                  </span>
                  <span className="rituel-nom">{h.nom}</span>
                  <span className="rituel-serie">
                    {serie > 0 ? (h.stats.unite === "jours" ? t.habitudes.jours(serie) : t.habitudes.semaines(serie)) : "—"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------- Fil du jour ----------

interface Bloc {
  cle: string;
  titre: string;
  debut: number;
  fin: number;
  libelle: string;
  genre: "evenement" | "tache";
  faite?: boolean;
  tache?: Tache;
  colonne: number;
  colonnes: number;
}

const PX_PAR_HEURE = 52;

function FilDuJour(p: {
  evenements: Evenement[];
  taches: Tache[];
  maintenant: number;
  heure: string;
  onOuvrirTache: (x: Tache) => void;
}) {
  const { t } = useApp();
  const { blocs, debut, fin } = useMemo(() => {
    const l: Bloc[] = [];
    for (const e of p.evenements) {
      if (!e.heure_debut) continue;
      const d = enMinutes(e.heure_debut);
      const f = e.heure_fin ? enMinutes(e.heure_fin) : d + 30;
      l.push({ cle: `e${e.id}`, titre: e.titre, debut: d, fin: f, libelle: e.heure_fin ? `${e.heure_debut} – ${e.heure_fin}` : e.heure_debut, genre: "evenement", colonne: 0, colonnes: 1 });
    }
    for (const x of p.taches) {
      if (!x.heure_debut) continue;
      const d = enMinutes(x.heure_debut);
      const f = x.heure_fin ? enMinutes(x.heure_fin) : d + (x.duree_estimee_min ?? 30);
      l.push({ cle: `t${x.id}`, titre: x.titre, debut: d, fin: Math.min(f, 24 * 60), libelle: x.heure_fin ? `${x.heure_debut} – ${x.heure_fin}` : x.heure_debut, genre: "tache", faite: x.statut === "termine", tache: x, colonne: 0, colonnes: 1 });
    }
    l.sort((u, v) => u.debut - v.debut || v.fin - u.fin);
    // Chevauchements : chaque groupe de blocs qui se croisent est réparti en colonnes.
    let groupe: Bloc[] = [];
    let finGroupe = -1;
    const fermer = () => {
      const n = Math.max(1, ...groupe.map((b) => b.colonne + 1));
      groupe.forEach((b) => (b.colonnes = n));
      groupe = [];
    };
    for (const b of l) {
      if (b.debut >= finGroupe) fermer();
      const prises = new Set(groupe.filter((g) => g.fin > b.debut).map((g) => g.colonne));
      let c = 0;
      while (prises.has(c)) c++;
      b.colonne = c;
      groupe.push(b);
      finGroupe = Math.max(finGroupe, b.fin);
    }
    fermer();
    const debut = Math.min(7, ...l.map((b) => Math.floor(b.debut / 60)));
    const fin = Math.max(22, ...l.map((b) => Math.ceil(b.fin / 60)));
    return { blocs: l, debut, fin: Math.min(fin, 24) };
  }, [p.evenements, p.taches]);

  const heures = Array.from({ length: fin - debut + 1 }, (_, i) => debut + i);
  const y = (min: number) => ((min - debut * 60) / 60) * PX_PAR_HEURE;
  const maintenantVisible = p.maintenant >= debut * 60 && p.maintenant <= fin * 60;

  return (
    <section className="bloc-jour fil-jour" aria-labelledby="titre-fil">
      <h2 id="titre-fil" className="intitule">{t.accueil.fil}</h2>
      {blocs.length === 0 && <p className="texte-doux fil-vide">{t.accueil.filVide}</p>}
      <div className="fil" style={{ height: (fin - debut) * PX_PAR_HEURE }}>
        {heures.map((h) => (
          <div key={h} className="fil-heure" style={{ top: y(h * 60) }}>
            <span>{enHeure(h * 60)}</span>
          </div>
        ))}
        {blocs.map((b) => {
          const hauteur = Math.max(22, y(b.fin) - y(b.debut) - 2);
          const court = hauteur < 40;
          const style = {
            top: y(b.debut) + 1,
            height: hauteur,
            left: `calc(56px + (100% - 56px) * ${b.colonne / b.colonnes})`,
            width: `calc((100% - 56px) / ${b.colonnes} - 6px)`,
          };
          const contenu = (
            <>
              <span className="fil-bloc-heure">{b.libelle}</span>
              <span className="fil-bloc-titre">{b.titre}</span>
            </>
          );
          return b.tache ? (
            <button
              key={b.cle}
              className={`fil-bloc fil-tache${court ? " court" : ""}${b.faite ? " faite" : ""}`}
              style={style}
              onClick={() => b.tache && p.onOuvrirTache(b.tache)}
            >
              {contenu}
            </button>
          ) : (
            <div key={b.cle} className={`fil-bloc fil-evenement${court ? " court" : ""}`} style={style}>
              {contenu}
            </div>
          );
        })}
        {maintenantVisible && (
          <div className="fil-maintenant" style={{ top: y(p.maintenant) }} aria-label={`${t.accueil.maintenant} ${p.heure}`}>
            <span>{p.heure}</span>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Ensuite et Demain ----------

function Ensuite(p: { evenements: Evenement[]; taches: Tache[]; jour: string; maintenant: number }) {
  const { t } = useApp();
  const elements = [
    ...p.evenements
      .filter((e) => e.date === p.jour && e.heure_debut)
      .map((e) => ({ titre: e.titre, debut: enMinutes(e.heure_debut!), fin: e.heure_fin ? enMinutes(e.heure_fin) : enMinutes(e.heure_debut!) })),
    ...p.taches
      .filter((x) => x.heure_debut && x.statut !== "termine")
      .map((x) => ({
        titre: x.titre,
        debut: enMinutes(x.heure_debut!),
        fin: x.heure_fin ? enMinutes(x.heure_fin) : enMinutes(x.heure_debut!) + (x.duree_estimee_min ?? 0),
      })),
  ]
    .filter((e) => e.fin > p.maintenant || e.debut >= p.maintenant)
    .sort((u, v) => u.debut - v.debut);
  const prochain = elements[0];
  return (
    <section className="carte carte-petite">
      <h2 className="intitule">{t.accueil.ensuite}</h2>
      {prochain ? (
        <>
          <p className="carte-petite-titre">{prochain.titre}</p>
          <p className="texte-doux">
            {enHeure(prochain.debut)} · {prochain.debut <= p.maintenant ? t.accueil.enCours : t.accueil.dans(prochain.debut - p.maintenant)}
          </p>
        </>
      ) : (
        <p className="texte-doux">{t.accueil.ensuiteVide}</p>
      )}
    </section>
  );
}

function Demain(p: { evenements: Evenement[]; taches: Tache[]; jour: string; onVoir: () => void }) {
  const { t } = useApp();
  const demain = ajouterJours(p.jour, 1);
  const premier = p.evenements
    .filter((e) => e.date === demain)
    .sort((u, v) => (u.heure_debut ?? "").localeCompare(v.heure_debut ?? ""))[0];
  const nb = p.taches.filter((x) => x.jour_planifie === demain && x.statut !== "termine").length;
  return (
    <section className="carte carte-petite">
      <div className="bloc-entete">
        <h2 className="intitule">{t.accueil.demain}</h2>
        <button className="bouton bouton-lien pousse-droite" onClick={p.onVoir}>
          {t.accueil.voirSemaine}
        </button>
      </div>
      <p className="carte-petite-titre">{premier ? premier.titre : t.accueil.demainAucunEvenement}</p>
      <p className="texte-doux">
        {premier && `${premier.heure_debut ?? t.accueil.journee} · `}
        {t.accueil.demainResume(nb)}
      </p>
    </section>
  );
}
