// Vue Semaine (V2.5, étape 8) : sept colonnes du lundi au dimanche, un bac « À planifier » à gauche,
// glisser-déposer avec les pointer events (sans bibliothèque), Alt + flèches au clavier, et un bouton
// « Mois » qui affiche la grille mensuelle (ex-page Agenda). Remplace les pages Tâches et Agenda.
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useApp } from "../contexte";
import { api, PRIORITES, type Evenement, type Priorite, type Tache } from "../lib/api";
import { useDonnees } from "../magasin";
import { ajouterJours, ajouterMois, debutSemaine, formaterDateCourte, formaterJour, formaterMois } from "../lib/dates";
import { nommerJour } from "../lib/capture";
import { FormulaireTache } from "../composants/FormulaireTache";
import { FormulaireEvenement } from "../composants/FormulaireEvenement";
import { GrilleMois, horaire } from "../composants/GrilleMois";
import { Icone } from "../composants/Icone";
import { BoutonFocus } from "../composants/BoutonFocus";
import { useFocus } from "../focus";
import { dureeLisible } from "../lib/focus";

const CHARGE_MAX_MIN = 8 * 60;

/** « Les trois de la semaine » choisis pendant la revue (étape 10), relus quand la semaine change. */
function LesTrois({ lundi }: { lundi: string }) {
  const { t } = useApp();
  const { taches, objectifs } = useDonnees();
  const [choix, setChoix] = useState<string[]>([]);
  useEffect(() => {
    let vivant = true;
    api.revueLire(lundi).then((r) => vivant && setChoix(r?.choix ?? [])).catch(() => vivant && setChoix([]));
    return () => {
      vivant = false;
    };
  }, [lundi]);
  // Un choix dont la tâche ou le jalon a été supprimé depuis est simplement ignoré.
  const elements = choix.flatMap((c) => {
    const [genre, id] = [c[0], Number(c.slice(2))];
    if (genre === "t") {
      const x = taches.find((y) => y.id === id);
      return x ? [{ cle: c, titre: x.titre, fait: x.statut === "termine", jalon: false }] : [];
    }
    const o = objectifs.find((y) => y.id === id);
    return o ? [{ cle: c, titre: o.titre, fait: o.statut === "atteint", jalon: true }] : [];
  });
  if (!elements.length) return null;
  return (
    <section className="les-trois" aria-label={t.bilan.lesTrois}>
      <span className="intitule">{t.bilan.lesTrois}</span>
      <ol>
        {elements.map((e) => (
          <li key={e.cle} className={e.fait ? "fait" : ""}>
            {e.jalon && <span className="revue-genre">{t.bilan.revue.jalon}</span>}
            <span className="texte-barrable">
              <span className="trait-barre">{e.titre}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
const SEUIL_GLISSER_PX = 5;

/** Minutes d'un événement (0 sans heure de fin). */
function dureeEvenement(e: Evenement): number {
  if (!e.heure_debut || !e.heure_fin) return 0;
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return Math.max(0, m(e.heure_fin) - m(e.heure_debut));
}

/** « 2 h 30 », « 45 min ». */
function heures(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

export function enRetard(x: Tache, jour: string): boolean {
  return x.statut !== "termine" && !!x.echeance && x.echeance < jour;
}

interface Glisse {
  tache: Tache;
  x: number;
  y: number;
  dx: number;
  dy: number;
  largeur: number;
  cible: string | null; // "" = bac, AAAA-MM-JJ = un jour, null = rien
}

export function Semaine({ onCapturer }: { onCapturer: (jour: string) => void }) {
  const { t } = useApp();
  const { taches, evenements, objectifs, jour, deplacerTache, planifierTache, tacheEnregistree, evenementEnregistre, supprimer, annoncer } =
    useDonnees();
  const s = t.semaine;
  const [lundi, setLundi] = useState(() => debutSemaine(jour));
  const [mode, setMode] = useState<"semaine" | "mois">("semaine");
  const [mois, setMois] = useState(jour);
  const [filtreObjectif, setFiltreObjectif] = useState("");
  const [filtrePriorite, setFiltrePriorite] = useState<Priorite | "">("");
  const [filtreCategorie, setFiltreCategorie] = useState("");
  const [edition, setEdition] = useState<{ tache?: Tache; jour?: string } | null>(null);
  const [editionEvt, setEditionEvt] = useState<{ evenement?: Evenement; date: string } | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [posee, setPosee] = useState<number | null>(null);
  const depart = useRef<{ tache: Tache; x: number; y: number; el: HTMLElement } | null>(null);
  const aGlisse = useRef(false);
  const fantome = useRef<HTMLDivElement>(null);

  const jours = useMemo(() => Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i)), [lundi]);
  const categories = useMemo(
    () => [...new Set(taches.map((x) => x.categorie).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [taches],
  );

  // Regroupement par jour, calculé une fois par changement de données (fluide avec 50 tâches et plus).
  const parJour = useMemo(() => {
    const m = new Map<string, { taches: Tache[]; evenements: Evenement[]; charge: number }>();
    for (const d of jours) m.set(d, { taches: [], evenements: [], charge: 0 });
    for (const x of taches) {
      const c = x.jour_planifie ? m.get(x.jour_planifie) : undefined;
      if (!c) continue;
      c.taches.push(x);
      if (x.statut !== "termine") c.charge += x.duree_estimee_min ?? 0;
    }
    for (const e of evenements) {
      const c = m.get(e.date);
      if (!c) continue;
      c.evenements.push(e);
      c.charge += dureeEvenement(e);
    }
    for (const c of m.values()) {
      c.evenements.sort((a, b) => (a.heure_debut ?? "").localeCompare(b.heure_debut ?? "") || a.id - b.id);
      c.taches.sort(
        (a, b) =>
          Number(a.statut === "termine") - Number(b.statut === "termine") ||
          (a.heure_debut ?? "99").localeCompare(b.heure_debut ?? "99") ||
          (a.rang_du_jour ?? 9) - (b.rang_du_jour ?? 9) ||
          a.position - b.position ||
          a.id - b.id,
      );
    }
    return m;
  }, [taches, evenements, jours]);

  const bac = useMemo(
    () =>
      taches
        .filter(
          (x) =>
            !x.jour_planifie &&
            x.statut !== "termine" &&
            (!filtrePriorite || x.priorite === filtrePriorite) &&
            (!filtreCategorie || x.categorie === filtreCategorie) &&
            (!filtreObjectif || String(x.objectif_id) === filtreObjectif),
        )
        .sort((a, b) => (a.echeance ?? "9999").localeCompare(b.echeance ?? "9999") || a.position - b.position),
    [taches, filtrePriorite, filtreCategorie, filtreObjectif],
  );
  const termineesSansJour = useMemo(() => taches.filter((x) => !x.jour_planifie && x.statut === "termine"), [taches]);

  /** Planifie et propose Annuler (remet le jour et la place d'avant). */
  function poser(x: Tache, vers: string | null) {
    if ((x.jour_planifie ?? null) === vers) return;
    const avant = { jour: x.jour_planifie, rang: x.rang_du_jour };
    // Changer de jour fait sortir la tâche des « trois » de son ancien jour.
    planifierTache(x, vers, null);
    setPosee(x.id);
    window.setTimeout(() => setPosee((p) => (p === x.id ? null : p)), 400);
    annoncer(vers ? s.deplaceeA(nommerJour(vers, jour)) : s.deplaceeSansJour, () => {
      const actuelle = taches.find((y) => y.id === x.id) ?? x;
      planifierTache(actuelle, avant.jour, avant.rang);
    });
  }

  // ----- Glisser-déposer (pointer events) -----
  function cibleSous(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-depot]");
    return el ? (el.dataset.depot ?? null) : null;
  }

  function surPointerDown(e: PointerEvent<HTMLElement>, x: Tache) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".case-ronde, .bouton-focus")) return;
    depart.current = { tache: x, x: e.clientX, y: e.clientY, el: e.currentTarget };
    aGlisse.current = false;
  }

  function surPointerMove(e: PointerEvent<HTMLElement>) {
    const d = depart.current;
    if (!d) return;
    if (!glisse) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < SEUIL_GLISSER_PX) return;
      const r = d.el.getBoundingClientRect();
      d.el.setPointerCapture(e.pointerId);
      aGlisse.current = true;
      setGlisse({ tache: d.tache, x: e.clientX, y: e.clientY, dx: d.x - r.left, dy: d.y - r.top, largeur: r.width, cible: null });
      return;
    }
    // La position du fantôme change sans re-rendre la vue ; seule la colonne visée met l'état à jour.
    if (fantome.current) {
      fantome.current.style.left = `${e.clientX - glisse.dx}px`;
      fantome.current.style.top = `${e.clientY - glisse.dy}px`;
    }
    const cible = cibleSous(e.clientX, e.clientY);
    if (cible !== glisse.cible) setGlisse({ ...glisse, cible });
  }

  function surPointerUp(e: PointerEvent<HTMLElement>) {
    const g = glisse;
    depart.current = null;
    if (!g) return;
    setGlisse(null);
    const cible = cibleSous(e.clientX, e.clientY);
    if (cible !== null) poser(g.tache, cible || null);
  }

  // ----- Clavier : Alt + ← / → déplace la tâche choisie d'un jour -----
  function surTouche(e: KeyboardEvent<HTMLElement>, x: Tache) {
    if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const base = x.jour_planifie ?? (e.key === "ArrowRight" ? ajouterJours(jour, -1) : ajouterJours(jour, 1));
    const vers = ajouterJours(base, e.key === "ArrowRight" ? 1 : -1);
    poser(x, vers);
    if (vers < lundi || vers > jours[6]) setLundi(debutSemaine(vers));
    // Garder le focus sur la tâche après son déplacement.
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-tache="${x.id}"]`)?.focus(), 30);
  }

  const ouvrir = (x: Tache) => {
    if (aGlisse.current) {
      aGlisse.current = false;
      return;
    }
    setEdition({ tache: x });
  };
  const cocher = (x: Tache) => deplacerTache(x, x.statut === "termine" ? "a_faire" : "termine");
  const lundiActuel = debutSemaine(jour);
  const caps = objectifs.filter((o) => o.statut === "en_cours" || o.statut === "en_pause");

  const propsCarte = (x: Tache) => ({
    tache: x,
    jour,
    souleve: glisse?.tache.id === x.id,
    posee: posee === x.id,
    onPointerDown: (e: PointerEvent<HTMLElement>) => surPointerDown(e, x),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => surTouche(e, x),
    onCocher: () => cocher(x),
    onOuvrir: () => ouvrir(x),
  });

  return (
    <div className="page semaine" onPointerMove={surPointerMove} onPointerUp={surPointerUp} onPointerCancel={() => { depart.current = null; setGlisse(null); }}>
      <header className="page-entete">
        <h1>{s.titre}</h1>
        <div className="semaine-actions">
          <div className="segments" role="tablist">
            {(["semaine", "mois"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "actif" : ""} onClick={() => setMode(m)}>
                {s[m]}
              </button>
            ))}
          </div>
          <button className="bouton" onClick={() => setEditionEvt({ date: mode === "mois" ? mois : jour })}>
            <Icone nom="plus" taille={16} /> {s.nouvelEvenement}
          </button>
          <button className="bouton bouton-principal" onClick={() => setEdition({})}>
            <Icone nom="plus" taille={16} /> {t.taches.nouvelle}
          </button>
        </div>
      </header>

      {mode === "mois" ? (
        <>
          <div className="barre-agenda">
            <div className="navigation-dates">
              <button className="bouton-icone" onClick={() => setMois(ajouterMois(mois, -1))} title={s.moisPrecedent} aria-label={s.moisPrecedent}>
                <Icone nom="gauche" />
              </button>
              <button className="bouton" onClick={() => setMois(jour)}>
                {s.aujourdhui}
              </button>
              <button className="bouton-icone" onClick={() => setMois(ajouterMois(mois, 1))} title={s.moisSuivant} aria-label={s.moisSuivant}>
                <Icone nom="droite" />
              </button>
            </div>
            <h2 className="titre-periode">{formaterMois(mois, t.locale)}</h2>
          </div>
          <GrilleMois
            date={mois}
            jour={jour}
            evenements={evenements}
            onChoisirJour={(d) => {
              setLundi(debutSemaine(d));
              setMode("semaine");
            }}
            onOuvrir={(e) => setEditionEvt({ evenement: e, date: e.date })}
          />
        </>
      ) : (
        <>
          <div className="barre-agenda">
            <div className="navigation-dates">
              <button className="bouton-icone" onClick={() => setLundi(ajouterJours(lundi, -7))} title={s.precedente} aria-label={s.precedente}>
                <Icone nom="gauche" />
              </button>
              <button className="bouton" onClick={() => setLundi(lundiActuel)} disabled={lundi === lundiActuel}>
                {s.aujourdhui}
              </button>
              <button className="bouton-icone" onClick={() => setLundi(ajouterJours(lundi, 7))} title={s.suivante} aria-label={s.suivante}>
                <Icone nom="droite" />
              </button>
            </div>
            <h2 className="titre-periode">{s.du(formaterDateCourte(jours[0], t.locale), formaterDateCourte(jours[6], t.locale))}</h2>
            <span className="aide-clavier texte-pale">{s.aideClavier}</span>
          </div>

          <LesTrois lundi={lundi} />

          <div className="semaine-corps">
            <aside className={`bac${glisse?.cible === "" ? " visee" : ""}`} data-depot="">
              <header className="bac-entete">
                <h2 className="intitule">{s.bac}</h2>
                <span className="compteur">{bac.length}</span>
              </header>
              <div className="bac-filtres">
                <select value={filtreObjectif} onChange={(e) => setFiltreObjectif(e.target.value)} aria-label={s.tousObjectifs}>
                  <option value="">{s.tousObjectifs}</option>
                  {caps.map((o) => (
                    <option key={o.id} value={o.id}>
                      {t.objectifs.types[o.type]} · {o.titre}
                    </option>
                  ))}
                </select>
                <select value={filtrePriorite} onChange={(e) => setFiltrePriorite(e.target.value as Priorite | "")} aria-label={s.toutesPriorites}>
                  <option value="">{s.toutesPriorites}</option>
                  {PRIORITES.map((p) => (
                    <option key={p} value={p}>
                      {t.taches.priorites[p]}
                    </option>
                  ))}
                </select>
                {categories.length > 0 && (
                  <select value={filtreCategorie} onChange={(e) => setFiltreCategorie(e.target.value)} aria-label={s.toutesCategories}>
                    <option value="">{s.toutesCategories}</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <ul className="bac-liste">
                {bac.length === 0 && <li className="texte-doux petit">{s.bacVide}</li>}
                {bac.map((x) => (
                  <CarteSemaine key={x.id} {...propsCarte(x)} avecEcheance />
                ))}
              </ul>
              <p className="aide">{s.bacAide}</p>
              {termineesSansJour.length > 0 && (
                <details className="bac-terminees">
                  <summary>{s.terminees(termineesSansJour.length)}</summary>
                  <ul className="bac-liste">
                    {termineesSansJour.map((x) => (
                      <CarteSemaine key={x.id} {...propsCarte(x)} />
                    ))}
                  </ul>
                </details>
              )}
            </aside>

            <div className="semaine-colonnes">
              {jours.map((d) => {
                const c = parJour.get(d)!;
                const estAujourdhui = d === jour;
                const ratio = Math.min(1, c.charge / CHARGE_MAX_MIN);
                return (
                  <section
                    key={d}
                    className={`colonne-jour${estAujourdhui ? " aujourdhui" : ""}${glisse?.cible === d ? " visee" : ""}${d < jour ? " passe" : ""}`}
                    data-depot={d}
                    onClick={(e) => {
                      // Un clic dans le vide de la colonne ouvre la capture avec ce jour.
                      if (e.target === e.currentTarget) onCapturer(d);
                    }}
                  >
                    <header className="colonne-jour-entete">
                      <span className="intitule">{formaterJour(d, t.locale, { weekday: "short" })}</span>
                      <span className="colonne-jour-date">{formaterJour(d, t.locale, { day: "numeric" })}</span>
                      <div className="jauge" title={s.charge(heures(c.charge))} aria-label={s.charge(heures(c.charge))} role="img">
                        <div className={`jauge-plein${c.charge > CHARGE_MAX_MIN ? " pleine" : ""}`} style={{ width: `${ratio * 100}%` }} />
                      </div>
                    </header>
                    <ul className="colonne-jour-liste">
                      {c.evenements.map((e) => (
                        <li key={`e${e.id}`}>
                          <button className="evenement-semaine" onClick={() => setEditionEvt({ evenement: e, date: e.date })}>
                            <span className="evenement-semaine-heure">{horaire(e, t.agenda.journee)}</span>
                            <span>{e.titre}</span>
                          </button>
                        </li>
                      ))}
                      {c.taches.map((x) => (
                        <CarteSemaine key={x.id} {...propsCarte(x)} />
                      ))}
                    </ul>
                    <button className="colonne-vide-zone" onClick={() => onCapturer(d)} aria-label={s.ajouterCeJour(nommerJour(d, jour))} title={s.ajouterCeJour(nommerJour(d, jour))}>
                      {c.taches.length + c.evenements.length === 0 && <span className="texte-pale petit">{s.colonneVide}</span>}
                    </button>
                  </section>
                );
              })}
            </div>
          </div>
        </>
      )}

      {glisse && (
        <div ref={fantome} className="tache-fantome" style={{ left: glisse.x - glisse.dx, top: glisse.y - glisse.dy, width: glisse.largeur }} aria-hidden="true">
          {glisse.tache.priorite === "urgente" && <span className="point-urgent" />}
          {glisse.tache.titre}
        </div>
      )}

      {edition && (
        <FormulaireTache
          tache={edition.tache}
          categories={categories}
          objectifs={objectifs}
          jourInitial={edition.jour}
          onFermer={() => setEdition(null)}
          onEnregistre={(maj) => {
            setEdition(null);
            tacheEnregistree(maj);
          }}
          onSupprimer={(x) => {
            setEdition(null);
            supprimer("tache", x.id, x.titre);
          }}
        />
      )}
      {editionEvt && (
        <FormulaireEvenement
          evenement={editionEvt.evenement}
          dateInitiale={editionEvt.date}
          onFermer={() => setEditionEvt(null)}
          onSupprimer={(e) => {
            setEditionEvt(null);
            supprimer("evenement", e.id, e.titre);
          }}
          onEnregistre={(maj) => {
            setEditionEvt(null);
            evenementEnregistre(maj);
          }}
        />
      )}
    </div>
  );
}

interface PropsCarte {
  tache: Tache;
  jour: string;
  souleve: boolean;
  posee: boolean;
  avecEcheance?: boolean;
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  onCocher: () => void;
  onOuvrir: () => void;
}

const CarteSemaine = memo(function CarteSemaine(p: PropsCarte) {
  const { t } = useApp();
  const x = p.tache;
  const faite = x.statut === "termine";
  const retard = enRetard(x, p.jour);
  const minutesFocus = useFocus().minutesTache(x.id);
  return (
    <li
      className={`tache-semaine${faite ? " faite" : ""}${p.souleve ? " souleve" : ""}${p.posee ? " posee" : ""}`}
      data-tache={x.id}
      tabIndex={0}
      onPointerDown={p.onPointerDown}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) p.onOuvrir();
        else p.onKeyDown(e);
      }}
      aria-label={x.titre}
    >
      <button
        className={`case-ronde petite${faite ? " cochee" : ""}`}
        onClick={p.onCocher}
        aria-pressed={faite}
        aria-label={`${x.titre} — ${t.accueil.marquerTerminee}`}
        title={t.accueil.marquerTerminee}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path className="trace-coche" d="M3.5 8.5l3 3 6-7" />
        </svg>
      </button>
      <button className="tache-semaine-titre" onClick={p.onOuvrir} title={t.commun.modifier} tabIndex={-1}>
        {x.priorite === "urgente" && !faite && <span className="point-urgent" aria-label={t.taches.priorites.urgente} />}
        <span className="texte-barrable">
          <span className="trait-barre">{x.titre}</span>
        </span>
        {(x.heure_debut || (p.avecEcheance && x.echeance) || x.demo || minutesFocus > 0) && (
          <span className="tache-semaine-meta">
            {x.heure_debut && <span>{x.heure_debut}</span>}
            {p.avecEcheance && x.echeance && (
              <span className={retard ? "en-retard" : ""}>
                {retard ? `${t.semaine.enRetard} · ` : ""}
                {formaterDateCourte(x.echeance, t.locale)}
              </span>
            )}
            {minutesFocus > 0 && <span title={t.focus.total(dureeLisible(minutesFocus))}>{t.focus.total(dureeLisible(minutesFocus))}</span>}
            {x.demo && <span className="etiquette demo">{t.commun.exemple}</span>}
          </span>
        )}
      </button>
      <BoutonFocus tache={x} />
    </li>
  );
});
