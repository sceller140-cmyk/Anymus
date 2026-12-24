// Capture rapide (V2.5, étape 6) : Ctrl K ou la loupe du rail ouvrent une barre unique pour
// noter (tâche, ou événement si le texte commence par « rdv »), chercher et changer de vue.
// La lecture du français est dans src/lib/capture.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../contexte";
import { useDonnees } from "../magasin";
import { api, type Evenement, type Tache } from "../lib/api";
import { heureLocale } from "../lib/dates";
import { finDepuis, lire, lireAller, nommerJour, normaliser } from "../lib/capture";
import { FormulaireTache } from "./FormulaireTache";
import { FormulaireEvenement } from "./FormulaireEvenement";
import { Icone } from "./Icone";
import type { Vue } from "../navigation";
import { useFocus } from "../focus";
import { lireFocus } from "../lib/focus";

export interface Destination {
  vue: Vue;
}

type Choix =
  | { type: "creer" }
  | { type: "aller"; vue: Destination; nom: string }
  | { type: "tache"; tache: Tache }
  | { type: "evenement"; evenement: Evenement }
  | { type: "objectif"; id: number; titre: string }
  | { type: "habitude"; id: number; nom: string }
  | { type: "focus"; duree: number | null; tache: Tache | null };

const MAX_RESULTATS = 8;

interface Props {
  ouverte: boolean;
  /** Jour déjà choisi (clic dans une colonne de la Semaine) : utilisé si le texte n'en donne pas. */
  jourInitial?: string;
  onFermer: () => void;
  onAller: (d: Destination) => void;
}

export function Capture({ ouverte, jourInitial, onFermer, onAller }: Props) {
  const { t, notifier, messageErreur } = useApp();
  const d = useDonnees();
  const [texte, setTexte] = useState("");
  const [choisi, setChoisi] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const [tacheOuverte, setTacheOuverte] = useState<Tache | null>(null);
  const [evenementOuvert, setEvenementOuvert] = useState<Evenement | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const precedent = useRef<HTMLElement | null>(null);
  const c = t.capture;

  // À l'ouverture : retient l'élément qui avait le curseur, vide la barre et y place le curseur.
  useEffect(() => {
    if (!ouverte) return;
    precedent.current = document.activeElement as HTMLElement | null;
    setTexte("");
    setChoisi(0);
    requestAnimationFrame(() => champ.current?.focus());
  }, [ouverte]);

  const fermer = (rendreCurseur = true) => {
    onFermer();
    if (rendreCurseur) requestAnimationFrame(() => precedent.current?.focus?.());
  };

  const focus = useFocus();
  const lu = useMemo(
    () =>
      lire(texte, {
        jour: d.jour,
        heure: heureLocale(),
        // Les objectifs en cours d'abord : ce sont eux que #mot vise le plus souvent.
        objectifs: [...d.objectifs]
          .sort((a, b) => Number(b.statut === "en_cours") - Number(a.statut === "en_cours"))
          .map((o) => ({ id: o.id, titre: o.titre })),
      }),
    [texte, d.jour, d.objectifs],
  );
  // Sans date dans le texte, le jour choisi dans la Semaine s'applique (et s'affiche en étiquette).
  const lecture = useMemo(() => {
    if (lu.jour || !jourInitial) return lu;
    return {
      ...lu,
      jour: jourInitial,
      etiquettes: [{ type: "date" as const, texte: nommerJour(jourInitial, d.jour) }, ...lu.etiquettes],
    };
  }, [lu, jourInitial, d.jour]);

  const choix = useMemo<Choix[]>(() => {
    const liste: Choix[] = [];
    const brut = texte.trim();
    if (!brut) return liste;
    // « focus 25 », « focus 50 », « focus Rendre le TP » : lancer un Focus (en premier choix).
    const f = lireFocus(brut);
    if (f) {
      const cle = normaliser(f.titre);
      const tache = cle
        ? (d.taches.filter((x) => x.statut !== "termine").find((x) => normaliser(x.titre).includes(cle)) ?? null)
        : null;
      if (!cle || tache) liste.push({ type: "focus", duree: f.duree, tache });
    }
    const aller = lireAller(brut);
    const nomsVues: Record<string, Destination> = {
      [t.navigation.vues.jour]: { vue: "jour" },
      [t.navigation.vues.semaine]: { vue: "semaine" },
      [t.navigation.vues.cap]: { vue: "cap" },
      [t.nav.parametres]: { vue: "parametres" },
    };
    if (aller) {
      const nom = Object.keys(nomsVues).find((k) => nomsVues[k].vue === aller) ?? aller;
      liste.push({ type: "aller", vue: { vue: aller }, nom });
    }
    liste.push({ type: "creer" });

    // Recherche : tous les mots tapés (deux lettres au moins) doivent se trouver dans le texte.
    const mots = normaliser(brut).split(/\s+/).filter((m) => m.length >= 2);
    if (mots.length === 0) return liste;
    const correspond = (...champs: string[]) => {
      const n = normaliser(champs.join(" "));
      return mots.every((m) => n.includes(m));
    };
    const trouves: Choix[] = [];
    for (const x of d.taches) if (correspond(x.titre, x.description, x.categorie)) trouves.push({ type: "tache", tache: x });
    for (const x of d.evenements) if (correspond(x.titre, x.description)) trouves.push({ type: "evenement", evenement: x });
    for (const x of d.objectifs) if (correspond(x.titre, x.description)) trouves.push({ type: "objectif", id: x.id, titre: x.titre });
    for (const x of d.habitudes) if (correspond(x.nom, x.objectif)) trouves.push({ type: "habitude", id: x.id, nom: x.nom });
    // Les tâches à faire avant les terminées.
    trouves.sort((a, b) => Number(a.type === "tache" && a.tache.statut === "termine") - Number(b.type === "tache" && b.tache.statut === "termine"));
    return [...liste, ...trouves.slice(0, MAX_RESULTATS)];
  }, [texte, d.taches, d.evenements, d.objectifs, d.habitudes, t]);

  useEffect(() => setChoisi(0), [texte]);

  const creer = async () => {
    const l = lecture;
    if (!l.titre) {
      notifier(c.titreManquant, "erreur");
      return;
    }
    setEnvoi(true);
    try {
      if (l.genre === "evenement") {
        const date = l.jour ?? d.jour;
        const e = await api.creerEvenement({
          titre: l.titre,
          description: "",
          date,
          heure_debut: l.heure,
          heure_fin: l.heure && l.duree ? finDepuis(l.heure, l.duree) : null,
        });
        d.evenementEnregistre(e);
        fermer();
        d.annoncer(c.evenementAjoute(nommerJour(date, d.jour)), () => {
          api
            .supprimerEvenement(e.id)
            .then(() => d.recharger(["evenements"]))
            .catch((err) => notifier(messageErreur(err), "erreur"));
        });
      } else {
        const tache = await api.creerTache({
          titre: l.titre,
          description: "",
          priorite: l.priorite ?? "normale",
          echeance: null,
          categorie: l.categorie ?? "",
          statut: "a_faire",
          objectif_id: l.objectifId,
          jour_planifie: l.jour,
          heure_debut: l.heure,
          heure_fin: l.heure && l.duree ? finDepuis(l.heure, l.duree) : null,
          duree_estimee_min: l.duree,
          rang_du_jour: null,
        });
        d.tacheEnregistree(tache);
        fermer();
        d.annoncer(l.jour ? c.ajouteeA(nommerJour(l.jour, d.jour)) : c.ajouteeSansDate, () => {
          api
            .supprimerTache(tache.id)
            .then(() => d.recharger(["taches", "objectifs"]))
            .catch((err) => notifier(messageErreur(err), "erreur"));
        });
      }
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    } finally {
      setEnvoi(false);
    }
  };

  const valider = (x: Choix | undefined) => {
    if (!x) return;
    switch (x.type) {
      case "creer":
        void creer();
        return;
      case "aller":
        fermer(false);
        onAller(x.vue);
        return;
      case "tache":
        fermer(false);
        setTacheOuverte(x.tache);
        return;
      case "evenement":
        fermer(false);
        setEvenementOuvert(x.evenement);
        return;
      case "objectif":
        fermer(false);
        onAller({ vue: "cap" });
        return;
      case "habitude":
        fermer(false);
        onAller({ vue: "cap" });
        return;
      case "focus":
        fermer(false);
        if (focus.session) focus.ouvrir();
        else if (x.duree) void focus.demarrer(x.tache?.id ?? null, x.duree, x.duree >= 50 ? 10 : 5);
        else if (x.tache) void focus.demarrer(x.tache.id, 25, 5);
        else focus.ouvrir();
    }
  };

  const touche = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      fermer();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setChoisi((i) => Math.min(i + 1, choix.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setChoisi((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && !envoi) {
      e.preventDefault();
      valider(choix[choisi]);
    }
  };

  const categories = useMemo(() => [...new Set(d.taches.map((x) => x.categorie).filter(Boolean))].sort(), [d.taches]);

  const libelle = (x: Choix) => {
    switch (x.type) {
      case "creer":
        return lecture.genre === "evenement" ? c.creerEvenement(lecture.titre || "…") : c.creerTache(lecture.titre || "…");
      case "aller":
        return c.aller(x.nom);
      case "tache":
        return x.tache.titre;
      case "evenement":
        return x.evenement.titre;
      case "objectif":
        return x.titre;
      case "habitude":
        return x.nom;
      case "focus":
        if (focus.session) return t.focus.deja;
        if (x.tache) return t.focus.lancerSur(x.tache.titre);
        return x.duree ? t.focus.lancerCapture(x.duree) : t.focus.lancerCaptureSans;
    }
  };
  const genre = (x: Choix) =>
    x.type === "tache" || x.type === "evenement" || x.type === "objectif" || x.type === "habitude"
      ? c.genres[x.type]
      : x.type === "aller"
        ? c.genres.vue
        : x.type === "focus"
          ? t.focus.titre
          : "";
  const detail = (x: Choix) => {
    if (x.type === "tache") return x.tache.jour_planifie ? nommerJour(x.tache.jour_planifie, d.jour) : x.tache.statut === "termine" ? t.taches.colonnes.termine : "";
    if (x.type === "evenement") return `${nommerJour(x.evenement.date, d.jour)}${x.evenement.heure_debut ? ` · ${x.evenement.heure_debut}` : ""}`;
    return "";
  };

  return (
    <>
      {ouverte && (
        <div className="capture-fond" onMouseDown={(e) => e.target === e.currentTarget && fermer()}>
          <div className="capture" role="dialog" aria-modal="true" aria-label={c.ouvrir}>
            <div className="capture-barre">
              <Icone nom="loupe" taille={18} />
              <input
                ref={champ}
                className="capture-champ"
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                onKeyDown={touche}
                placeholder={c.placeholder}
                aria-label={c.ouvrir}
                aria-activedescendant={choix.length ? `capture-choix-${choisi}` : undefined}
                maxLength={300}
                spellCheck={false}
              />
            </div>
            {lecture.etiquettes.length > 0 && (
              <div className="capture-etiquettes">
                {lecture.etiquettes.map((e, i) => (
                  <span key={i} className={`etiquette-capture etiquette-${e.type}`}>
                    {e.texte}
                  </span>
                ))}
              </div>
            )}
            {choix.length > 0 && (
              <ul className="capture-choix" role="listbox">
                {choix.map((x, i) => (
                  <li
                    key={i}
                    id={`capture-choix-${i}`}
                    role="option"
                    aria-selected={i === choisi}
                    className={`capture-ligne${i === choisi ? " choisie" : ""}${x.type === "creer" ? " ligne-creer" : ""}`}
                    onMouseEnter={() => setChoisi(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      valider(x);
                    }}
                  >
                    {x.type === "creer" ? <Icone nom="plus" taille={15} /> : <span className="capture-genre">{genre(x)}</span>}
                    <span className="capture-libelle">{libelle(x)}</span>
                    <span className="capture-detail">{detail(x)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="capture-aide">{c.aide}</p>
          </div>
        </div>
      )}
      {tacheOuverte && (
        <FormulaireTache
          tache={tacheOuverte}
          categories={categories}
          objectifs={d.objectifs}
          onFermer={() => setTacheOuverte(null)}
          onEnregistre={(x) => {
            d.tacheEnregistree(x);
            setTacheOuverte(null);
          }}
          onSupprimer={(x) => {
            setTacheOuverte(null);
            d.supprimer("tache", x.id, x.titre);
          }}
        />
      )}
      {evenementOuvert && (
        <FormulaireEvenement
          evenement={evenementOuvert}
          dateInitiale={evenementOuvert.date}
          onFermer={() => setEvenementOuvert(null)}
          onEnregistre={(x) => {
            d.evenementEnregistre(x);
            setEvenementOuvert(null);
          }}
        />
      )}
    </>
  );
}
