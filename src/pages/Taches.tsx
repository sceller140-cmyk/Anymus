// Tâches : Kanban à trois colonnes, recherche, filtres, tri, glisser-déposer.
import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { useApp } from "../contexte";
import { api, PRIORITES, STATUTS, type Objectif, type Priorite, type Statut, type Tache } from "../lib/api";
import { aujourdhui, formaterDateCourte } from "../lib/dates";
import { FormulaireTache } from "../composants/FormulaireTache";
import { Confirmation } from "../composants/Modale";
import { Icone } from "../composants/Icone";

type Tri = "manuel" | "echeance" | "priorite";
const POIDS_PRIORITE: Record<Priorite, number> = { urgente: 0, elevee: 1, normale: 2, basse: 3 };

export function estEnRetard(t: Tache, jour: string): boolean {
  return t.statut !== "termine" && !!t.echeance && t.echeance < jour;
}

export function Taches() {
  const { t, messageErreur, notifier } = useApp();
  const [taches, setTaches] = useState<Tache[] | null>(null);
  const [objectifs, setObjectifs] = useState<Objectif[]>([]);
  const [recherche, setRecherche] = useState("");
  const [filtrePriorite, setFiltrePriorite] = useState<Priorite | "">("");
  const [filtreCategorie, setFiltreCategorie] = useState("");
  const [retardSeulement, setRetardSeulement] = useState(false);
  const [tri, setTri] = useState<Tri>("manuel");
  const [edition, setEdition] = useState<{ tache?: Tache; statut?: Statut } | null>(null);
  const [aSupprimer, setASupprimer] = useState<Tache | null>(null);
  const [survol, setSurvol] = useState<Statut | null>(null);
  const jour = aujourdhui();

  const charger = useCallback(async () => {
    try {
      const [ta, ob] = await Promise.all([api.taches(), api.objectifs()]);
      setTaches(ta);
      setObjectifs(ob);
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }, [messageErreur, notifier]);

  useEffect(() => {
    charger();
  }, [charger]);

  const categories = useMemo(
    () => [...new Set((taches ?? []).map((x) => x.categorie).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [taches],
  );

  const filtrees = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase();
    return (taches ?? []).filter(
      (x) =>
        (!q || `${x.titre} ${x.description} ${x.categorie}`.toLocaleLowerCase().includes(q)) &&
        (!filtrePriorite || x.priorite === filtrePriorite) &&
        (!filtreCategorie || x.categorie === filtreCategorie) &&
        (!retardSeulement || estEnRetard(x, jour)),
    );
  }, [taches, recherche, filtrePriorite, filtreCategorie, retardSeulement, jour]);

  const trier = (liste: Tache[]) => {
    const l = [...liste];
    if (tri === "echeance")
      l.sort((a, b) => (a.echeance ?? "9999").localeCompare(b.echeance ?? "9999") || a.position - b.position);
    else if (tri === "priorite")
      l.sort((a, b) => POIDS_PRIORITE[a.priorite] - POIDS_PRIORITE[b.priorite] || a.position - b.position);
    else l.sort((a, b) => a.position - b.position || a.id - b.id);
    return l;
  };

  const filtresActifs = !!(recherche || filtrePriorite || filtreCategorie || retardSeulement);

  async function deplacer(tache: Tache, statut: Statut) {
    if (tache.statut === statut) return;
    try {
      const maj = await api.deplacerTache(tache.id, statut);
      setTaches((l) => (l ?? []).map((x) => (x.id === maj.id ? maj : x)));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function supprimer(tache: Tache) {
    setASupprimer(null);
    try {
      await api.supprimerTache(tache.id);
      setTaches((l) => (l ?? []).filter((x) => x.id !== tache.id));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  function deposer(e: DragEvent, statut: Statut) {
    e.preventDefault();
    setSurvol(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const tache = taches?.find((x) => x.id === id);
    if (tache) deplacer(tache, statut);
  }

  if (!taches) return <p className="vide">{t.commun.chargement}</p>;

  return (
    <div className="page">
      <header className="page-entete">
        <h1>{t.taches.titre}</h1>
        <button className="bouton bouton-principal" onClick={() => setEdition({})}>
          <Icone nom="plus" taille={16} /> {t.taches.nouvelle}
        </button>
      </header>

      <div className="barre-filtres">
        <input
          type="search"
          className="recherche"
          placeholder={t.taches.rechercher}
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
        <select value={filtrePriorite} onChange={(e) => setFiltrePriorite(e.target.value as Priorite | "")}>
          <option value="">{t.taches.toutesPriorites}</option>
          {PRIORITES.map((p) => (
            <option key={p} value={p}>
              {t.taches.priorites[p]}
            </option>
          ))}
        </select>
        <select value={filtreCategorie} onChange={(e) => setFiltreCategorie(e.target.value)}>
          <option value="">{t.taches.toutesCategories}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={tri} onChange={(e) => setTri(e.target.value as Tri)}>
          {(Object.keys(t.taches.tri) as Tri[]).map((k) => (
            <option key={k} value={k}>
              {t.taches.tri[k]}
            </option>
          ))}
        </select>
        <label className="case">
          <input type="checkbox" checked={retardSeulement} onChange={(e) => setRetardSeulement(e.target.checked)} />
          {t.taches.retardSeulement}
        </label>
        {filtresActifs && (
          <>
            <span className="texte-doux">{t.taches.resultats(filtrees.length)}</span>
            <button
              className="bouton bouton-lien"
              onClick={() => {
                setRecherche("");
                setFiltrePriorite("");
                setFiltreCategorie("");
                setRetardSeulement(false);
              }}
            >
              {t.taches.reinitialiserFiltres}
            </button>
          </>
        )}
      </div>

      <div className="kanban">
        {STATUTS.map((statut, i) => {
          const liste = trier(filtrees.filter((x) => x.statut === statut));
          return (
            <section
              key={statut}
              className={`colonne${survol === statut ? " survol" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setSurvol(statut);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvol(null);
              }}
              onDrop={(e) => deposer(e, statut)}
            >
              <header className="colonne-entete">
                <h2>{t.taches.colonnes[statut]}</h2>
                <span className="compteur">{liste.length}</span>
                <button
                  className="bouton-icone"
                  title={t.taches.nouvelle}
                  aria-label={t.taches.nouvelle}
                  onClick={() => setEdition({ statut })}
                >
                  <Icone nom="plus" taille={16} />
                </button>
              </header>
              <div className="colonne-liste">
                {liste.length === 0 && (
                  <p className="colonne-vide">{survol === statut ? t.taches.deposerIci : t.taches.colonneVide}</p>
                )}
                {liste.map((x) => (
                  <CarteTache
                    key={x.id}
                    tache={x}
                    jour={jour}
                    objectif={objectifs.find((o) => o.id === x.objectif_id)}
                    precedent={STATUTS[i - 1]}
                    suivant={STATUTS[i + 1]}
                    onOuvrir={() => setEdition({ tache: x })}
                    onDeplacer={(s) => deplacer(x, s)}
                    onSupprimer={() => setASupprimer(x)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {edition && (
        <FormulaireTache
          tache={edition.tache}
          statutInitial={edition.statut}
          categories={categories}
          objectifs={objectifs}
          onFermer={() => setEdition(null)}
          onEnregistre={(maj) => {
            setEdition(null);
            setTaches((l) => {
              const liste = l ?? [];
              return liste.some((x) => x.id === maj.id) ? liste.map((x) => (x.id === maj.id ? maj : x)) : [...liste, maj];
            });
          }}
        />
      )}

      {aSupprimer && (
        <Confirmation
          titre={t.commun.supprimer}
          message={<p>{t.taches.confirmerSuppression(aSupprimer.titre)}</p>}
          libelleConfirmer={t.commun.supprimer}
          danger
          onAnnuler={() => setASupprimer(null)}
          onConfirmer={() => supprimer(aSupprimer)}
        />
      )}
    </div>
  );
}

interface PropsCarte {
  tache: Tache;
  jour: string;
  objectif?: Objectif;
  precedent?: Statut;
  suivant?: Statut;
  onOuvrir: () => void;
  onDeplacer: (s: Statut) => void;
  onSupprimer: () => void;
}

function CarteTache({ tache, jour, objectif, precedent, suivant, onOuvrir, onDeplacer, onSupprimer }: PropsCarte) {
  const { t } = useApp();
  const retard = estEnRetard(tache, jour);
  const duJour = tache.echeance === jour && tache.statut !== "termine";

  return (
    <article
      className={`carte-tache priorite-${tache.priorite}${tache.statut === "termine" ? " terminee" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(tache.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      onDoubleClick={onOuvrir}
    >
      <button className="carte-titre" onClick={onOuvrir} title={t.commun.modifier}>
        {tache.titre}
      </button>
      {tache.description && <p className="carte-description">{tache.description}</p>}
      <div className="carte-meta">
        <span className={`pastille pastille-${tache.priorite}`}>{t.taches.priorites[tache.priorite]}</span>
        {tache.categorie && <span className="etiquette">{tache.categorie}</span>}
        {objectif && (
          <span className="etiquette etiquette-objectif" title={t.taches.champs.objectif}>
            ◎ {objectif.titre}
          </span>
        )}
        {tache.echeance && (
          <span className={`echeance${retard ? " en-retard" : duJour ? " du-jour" : ""}`}>
            {retard ? `${t.taches.enRetard} · ` : duJour ? `${t.taches.aujourdhui} · ` : ""}
            {formaterDateCourte(tache.echeance, t.locale)}
          </span>
        )}
        {tache.demo && <span className="etiquette demo">{t.commun.exemple}</span>}
      </div>
      <div className="carte-actions">
        {precedent && (
          <button className="bouton-icone" title={t.taches.versGauche} aria-label={t.taches.versGauche} onClick={() => onDeplacer(precedent)}>
            <Icone nom="gauche" taille={16} />
          </button>
        )}
        {suivant && (
          <button className="bouton-icone" title={t.taches.versDroite} aria-label={t.taches.versDroite} onClick={() => onDeplacer(suivant)}>
            <Icone nom="droite" taille={16} />
          </button>
        )}
        {tache.statut === "a_faire" && (
          <button className="bouton-icone" title={t.taches.terminer} aria-label={t.taches.terminer} onClick={() => onDeplacer("termine")}>
            <Icone nom="coche" taille={16} />
          </button>
        )}
        <span className="espace" />
        <button className="bouton-icone" title={t.commun.modifier} aria-label={t.commun.modifier} onClick={onOuvrir}>
          <Icone nom="crayon" taille={16} />
        </button>
        <button className="bouton-icone danger" title={t.commun.supprimer} aria-label={t.commun.supprimer} onClick={onSupprimer}>
          <Icone nom="corbeille" taille={16} />
        </button>
      </div>
    </article>
  );
}
