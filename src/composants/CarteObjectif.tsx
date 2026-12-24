// Carte d'un objectif (cap ou jalon) : titre, progression, étapes, tâches liées.
// Utilisée par le détail d'un cap dans la vue Cap (V2.5, étape 8 ; vient de l'ancienne page Objectifs).
import { useEffect, useState } from "react";
import { useApp } from "../contexte";
import { type Etape, type Objectif, type Tache } from "../lib/api";
import { useDonnees } from "../magasin";
import { formaterJour } from "../lib/dates";
import { Icone } from "./Icone";

export const objectifActif = (o: Objectif) => o.statut === "en_cours" || o.statut === "en_pause";
const actif = objectifActif;

/** Texte des dates d'un objectif (« du … au … », « jusqu'au … »). */
export function periodeObjectif(o: Objectif, t: ReturnType<typeof useApp>["t"]): string {
  // Avec l'année : un objectif peut s'étendre sur plusieurs années.
  const f = (d: string) => formaterJour(d, t.locale, { day: "numeric", month: "short", year: "numeric" });
  if (o.date_debut && o.date_fin) return t.objectifs.duAu(f(o.date_debut), f(o.date_fin));
  if (o.date_fin) return t.objectifs.jusquau(f(o.date_fin));
  if (o.date_debut) return t.objectifs.apartirDu(f(o.date_debut));
  return "";
}

export interface PropsCarte {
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

export function CarteObjectif(p: PropsCarte) {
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
