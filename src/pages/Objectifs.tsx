// Objectifs (V2.5, étape 7) : des caps et leurs jalons datés, étapes, tâches liées, progression.
import { useEffect, useMemo, useState } from "react";
import { useApp } from "../contexte";
import { type Etape, type Objectif, type Tache, type TypeObjectif } from "../lib/api";
import { useDonnees } from "../magasin";
import { formaterJour } from "../lib/dates";
import { FormulaireObjectif } from "../composants/FormulaireObjectif";
import { FormulaireTache } from "../composants/FormulaireTache";
import { Icone } from "../composants/Icone";

const actif = (o: Objectif) => o.statut === "en_cours" || o.statut === "en_pause";

export function Objectifs() {
  const { t } = useApp();
  const { objectifs, taches, recharger, supprimer, jour } = useDonnees();
  const [filtreNiveau, setFiltreNiveau] = useState<TypeObjectif | "">("");
  const [afficherTermines, setAfficherTermines] = useState(false);
  const [ouverts, setOuverts] = useState<Set<number>>(new Set());
  const [edition, setEdition] = useState<{ objectif?: Objectif; parent?: Objectif } | null>(null);
  const [nouvelleTache, setNouvelleTache] = useState<Objectif | null>(null);

  const visibles = useMemo(
    () =>
      objectifs.filter((o) => (afficherTermines || actif(o)) && (!filtreNiveau || o.type === filtreNiveau)),
    [objectifs, afficherTermines, filtreNiveau],
  );

  // Au-delà de trois caps en cours, un conseil discret (aucune limite technique).
  const capsEnCours = objectifs.filter((o) => o.type === "cap" && o.statut === "en_cours").length;

  // Vue en arbre (caps et leurs jalons) ou liste à plat (un seul type).
  const idsVisibles = new Set(visibles.map((o) => o.id));
  const racines = filtreNiveau
    ? visibles
    : visibles.filter((o) => o.parent_id === null || !idsVisibles.has(o.parent_id));
  const enfantsDe = (id: number) => (filtreNiveau ? [] : visibles.filter((o) => o.parent_id === id));

  const basculer = (id: number) =>
    setOuverts((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const rendre = (o: Objectif, profondeur: number) => (
    <div key={o.id} className="branche" style={{ marginLeft: profondeur ? "1.6rem" : 0 }}>
      <CarteObjectif
        objectif={o}
        taches={taches.filter((x) => x.objectif_id === o.id)}
        sousObjectifs={objectifs.filter((x) => x.parent_id === o.id).length}
        depasse={o.type === "jalon" && !!o.date_fin && o.date_fin < jour && actif(o)}
        ouvert={ouverts.has(o.id)}
        onBasculer={() => basculer(o.id)}
        onModifier={() => setEdition({ objectif: o })}
        onSousObjectif={() => setEdition({ parent: o })}
        onSupprimer={() => supprimer("objectif", o.id, o.titre)}
        onNouvelleTache={() => setNouvelleTache(o)}
      />
      {enfantsDe(o.id).map((e) => rendre(e, profondeur + 1))}
    </div>
  );

  return (
    <div className="page objectifs">
      <header className="page-entete">
        <h1>{t.objectifs.titre}</h1>
        <button className="bouton bouton-principal" onClick={() => setEdition({})}>
          <Icone nom="plus" taille={16} /> {t.objectifs.nouveau}
        </button>
      </header>

      {objectifs.length === 0 ? (
        <div className="etat-vide carte">
          <Icone nom="objectifs" taille={36} />
          <h2>{t.objectifs.vide}</h2>
          <p className="texte-doux">{t.objectifs.videTexte}</p>
          <button className="bouton bouton-principal" onClick={() => setEdition({})}>
            <Icone nom="plus" taille={16} /> {t.objectifs.nouveau}
          </button>
        </div>
      ) : (
        <>
          {capsEnCours > 3 && <p className="conseil-caps">{t.objectifs.tropDeCaps(capsEnCours)}</p>}
          <div className="barre-filtres">
            <div className="segments">
              <button className={filtreNiveau === "" ? "actif" : ""} onClick={() => setFiltreNiveau("")}>
                {t.objectifs.tous}
              </button>
              {(["cap", "jalon"] as TypeObjectif[]).map((n) => (
                <button key={n} className={filtreNiveau === n ? "actif" : ""} onClick={() => setFiltreNiveau(n)}>
                  {t.objectifs.typesPluriel[n]}
                </button>
              ))}
            </div>
            <label className="case">
              <input type="checkbox" checked={afficherTermines} onChange={(e) => setAfficherTermines(e.target.checked)} />
              {t.objectifs.afficherTermines}
            </label>
          </div>
          {racines.length === 0 ? (
            <p className="vide">{t.objectifs.aucunResultat}</p>
          ) : (
            <div className="arbre-objectifs">{racines.map((o) => rendre(o, 0))}</div>
          )}
        </>
      )}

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
          onEnregistre={() => {
            setOuverts((s) => new Set(s).add(nouvelleTache.id));
            setNouvelleTache(null);
            recharger(["objectifs", "taches"]);
          }}
        />
      )}

    </div>
  );
}

/** Texte des dates d'un objectif (« du … au … », « jusqu'au … »). */
export function periodeObjectif(o: Objectif, t: ReturnType<typeof useApp>["t"]): string {
  // Avec l'année : un objectif peut s'étendre sur plusieurs années.
  const f = (d: string) => formaterJour(d, t.locale, { day: "numeric", month: "short", year: "numeric" });
  if (o.date_debut && o.date_fin) return t.objectifs.duAu(f(o.date_debut), f(o.date_fin));
  if (o.date_fin) return t.objectifs.jusquau(f(o.date_fin));
  if (o.date_debut) return t.objectifs.apartirDu(f(o.date_debut));
  return "";
}

interface PropsCarte {
  objectif: Objectif;
  taches: Tache[];
  sousObjectifs: number;
  depasse: boolean;
  ouvert: boolean;
  onBasculer: () => void;
  onModifier: () => void;
  onSousObjectif: () => void;
  onSupprimer: () => void;
  onNouvelleTache: () => void;
}

function CarteObjectif(p: PropsCarte) {
  const { t } = useApp();
  const { ajouterEtape: ajouterEtapeMagasin, deplacerTache } = useDonnees();
  const o = p.objectif;
  const [nouvelleEtape, setNouvelleEtape] = useState("");
  const etapesFaites = o.etapes.filter((e) => e.faite).length;
  const periode = periodeObjectif(o, t);

  function ajouterEtape() {
    const titre = nouvelleEtape.trim();
    if (!titre) return;
    setNouvelleEtape("");
    ajouterEtapeMagasin(o.id, titre);
  }

  return (
    <article className={`carte carte-objectif type-${o.type}${actif(o) ? "" : " inactif"}`}>
      <div className="objectif-ligne">
        <button
          className="bouton-icone"
          onClick={p.onBasculer}
          aria-expanded={p.ouvert}
          title={p.ouvert ? t.objectifs.masquer : t.objectifs.details}
          aria-label={p.ouvert ? t.objectifs.masquer : t.objectifs.details}
        >
          <span className={`chevron${p.ouvert ? " ouvert" : ""}`}>
            <Icone nom="droite" taille={16} />
          </span>
        </button>
        <div className="objectif-principal">
          <div className="objectif-titre-ligne">
            <button className="objectif-titre" onClick={p.onBasculer}>
              {o.titre}
            </button>
            <span className="etiquette etiquette-niveau">{t.objectifs.types[o.type]}</span>
            {p.depasse && (
              <span className="jalon-depasse">
                <span className="point-urgent" aria-hidden="true" /> {t.objectifs.jalonDepasse}
              </span>
            )}
            {o.statut !== "en_cours" && <span className={`etiquette statut-${o.statut}`}>{t.objectifs.statuts[o.statut]}</span>}
            {o.important && <span className="etiquette etiquette-important">★ {t.objectifs.important}</span>}
          </div>
          <p className="objectif-meta texte-doux">
            {[
              periode,
              o.etapes.length ? t.objectifs.resumeEtapes(etapesFaites, o.etapes.length) : "",
              o.taches_liees ? t.objectifs.resumeTaches(o.taches_terminees, o.taches_liees) : "",
              p.sousObjectifs ? `${t.objectifs.jalons} : ${p.sousObjectifs}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="objectif-progression">
          <div className="barre-progression" role="progressbar" aria-valuenow={o.progression} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${o.progression}%` }} />
          </div>
          <span className="pourcent">
            {o.progression} %{o.progression_manuelle !== null && o.statut !== "atteint" && <small> ({t.objectifs.manuel})</small>}
          </span>
        </div>
        <div className="objectif-actions">
          {o.type === "cap" && (
            <button className="bouton-icone" title={t.objectifs.nouveauJalon} aria-label={t.objectifs.nouveauJalon} onClick={p.onSousObjectif}>
              <Icone nom="plus" taille={16} />
            </button>
          )}
          <button className="bouton-icone" title={t.commun.modifier} aria-label={t.commun.modifier} onClick={p.onModifier}>
            <Icone nom="crayon" taille={16} />
          </button>
          <button className="bouton-icone danger" title={t.commun.supprimer} aria-label={t.commun.supprimer} onClick={p.onSupprimer}>
            <Icone nom="corbeille" taille={16} />
          </button>
        </div>
      </div>

      {p.ouvert && (
        <div className="objectif-detail">
          {o.description && <p className="objectif-description">{o.description}</p>}
          <div className="objectif-colonnes">
            <section>
              <h3>{t.objectifs.etapes}</h3>
              {o.etapes.length === 0 && <p className="texte-doux petit">{t.objectifs.aucuneEtape}</p>}
              <ul className="liste-etapes">
                {o.etapes.map((e) => (
                  <LigneEtape key={e.id} etape={e} />
                ))}
              </ul>
              <div className="ajout-etape">
                <input
                  value={nouvelleEtape}
                  maxLength={200}
                  placeholder={t.objectifs.nouvelleEtape}
                  onChange={(e) => setNouvelleEtape(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && ajouterEtape()}
                />
                <button className="bouton" onClick={ajouterEtape} disabled={!nouvelleEtape.trim()}>
                  {t.commun.ajouter}
                </button>
              </div>
            </section>
            <section>
              <h3>{t.objectifs.tachesLiees}</h3>
              {p.taches.length === 0 ? (
                <p className="texte-doux petit">{t.objectifs.aucuneTacheLiee}</p>
              ) : (
                <ul className="liste-simple">
                  {p.taches.map((x) => (
                    <li key={x.id} className={x.statut === "termine" ? "terminee" : ""}>
                      <button
                        className={`case-ronde${x.statut === "termine" ? " cochee" : ""}`}
                        title={t.taches.terminer}
                        aria-label={t.taches.terminer}
                        onClick={() => deplacerTache(x, x.statut === "termine" ? "a_faire" : "termine")}
                      >
                        <Icone nom="coche" taille={14} />
                      </button>
                      <span className="ligne-titre">{x.titre}</span>
                      <span className="etiquette">{t.taches.colonnes[x.statut]}</span>
                    </li>
                  ))}
                </ul>
              )}
              <button className="bouton bouton-lien" onClick={p.onNouvelleTache}>
                <Icone nom="plus" taille={14} /> {t.objectifs.nouvelleTacheLiee}
              </button>
            </section>
          </div>
        </div>
      )}
    </article>
  );
}

function LigneEtape({ etape }: { etape: Etape }) {
  const { t } = useApp();
  const { modifierEtape, supprimer } = useDonnees();
  const [titre, setTitre] = useState(etape.titre);
  useEffect(() => setTitre(etape.titre), [etape.titre]);

  return (
    <li className={etape.faite ? "faite" : ""}>
      <input
        type="checkbox"
        checked={etape.faite}
        onChange={(e) => modifierEtape(etape, etape.titre, e.target.checked)}
        aria-label={etape.titre}
      />
      <input
        className="champ-discret"
        value={titre}
        maxLength={200}
        onChange={(e) => setTitre(e.target.value)}
        onBlur={() => {
          if (!titre.trim()) setTitre(etape.titre);
          else if (titre.trim() !== etape.titre) modifierEtape(etape, titre.trim(), etape.faite);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      <button
        className="bouton-icone danger"
        title={t.commun.supprimer}
        aria-label={t.commun.supprimer}
        onClick={() => supprimer("etape", etape.id, etape.titre)}
      >
        <Icone nom="corbeille" taille={14} />
      </button>
    </li>
  );
}
