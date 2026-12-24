// Calque Focus (V2.5, étape 9) : par-dessus la vue en cours, fond noir uni, grand anneau or qui se vide.
// Échap le réduit en pastille sans l'arrêter. Le temps vient des horodatages (src/lib/focus.ts) ;
// l'affichage se rafraîchit quatre fois par seconde, mais rien n'est compté par ce rafraîchissement.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useApp } from "../contexte";
import { useDonnees } from "../magasin";
import { useFocus } from "../focus";
import { chrono, dureeLisible, secondesRestantes } from "../lib/focus";

const DUREES = [
  { duree: 25, pause: 5 },
  { duree: 50, pause: 10 },
] as const;

/** Son doux de fin : deux notes sinusoïdales courtes, sans fichier audio. */
function sonDeFin() {
  try {
    const ctx = new AudioContext();
    [523.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.2);
    });
    window.setTimeout(() => ctx.close(), 2000);
  } catch {
    // Pas de son disponible : la fin s'affiche quand même.
  }
}

/** Rafraîchit l'affichage régulièrement (le temps lui-même vient des horodatages). */
function useMaintenant(actif: boolean): number {
  const [t, setT] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (!actif) return;
    setT(Date.now() / 1000);
    const id = window.setInterval(() => setT(Date.now() / 1000), 250);
    return () => window.clearInterval(id);
  }, [actif]);
  return t;
}

function Anneau({ part, taille, epaisseur }: { part: number; taille: number; epaisseur: number }) {
  const r = 50 - epaisseur / 2;
  const tour = 2 * Math.PI * r;
  return (
    <svg className="focus-anneau" viewBox="0 0 100 100" width={taille} height={taille} aria-hidden="true">
      <circle className="focus-anneau-fond" cx="50" cy="50" r={r} strokeWidth={epaisseur} />
      <circle
        className="focus-anneau-plein"
        cx="50"
        cy="50"
        r={r}
        strokeWidth={epaisseur}
        strokeDasharray={tour}
        strokeDashoffset={tour * (1 - Math.max(0, Math.min(1, part)))}
      />
    </svg>
  );
}

export function CalqueFocus() {
  const { t } = useApp();
  const { taches, deplacerTache } = useDonnees();
  const f = useFocus();
  const ft = t.focus;
  const s = f.session;
  const maintenant = useMaintenant(f.calque !== "ferme");
  const restant = s ? secondesRestantes(s, maintenant) : 0;
  const enPause = !!s?.en_pause_depuis;
  const tache = s?.tache_id ? taches.find((x) => x.id === s.tache_id) : undefined;
  const [note, setNote] = useState<string | null>(null);
  const champNote = useRef<HTMLInputElement>(null);
  const calqueRef = useRef<HTMLDivElement>(null);
  const finEnvoyee = useRef<number | null>(null);

  // Le temps est écoulé : la session se termine (une seule fois), avec un son doux.
  useEffect(() => {
    if (!s || enPause || restant > 0 || finEnvoyee.current === s.id) return;
    finEnvoyee.current = s.id;
    sonDeFin();
    f.terminer("terminee");
  }, [s, enPause, restant, f]);

  // Fin de la pause entre deux sessions.
  const pauseFinie = f.ecran.type === "pause" && maintenant * 1000 >= f.ecran.finMs;
  const sonPause = useRef<number | null>(null);
  useEffect(() => {
    if (f.ecran.type === "pause" && pauseFinie && sonPause.current !== f.ecran.finMs) {
      sonPause.current = f.ecran.finMs;
      sonDeFin();
    }
  }, [pauseFinie, f.ecran]);

  // Clavier : Échap réduit, Espace met en pause ou reprend, I ajoute une interruption.
  useEffect(() => {
    if (f.calque !== "ouvert") return;
    const surTouche = (e: KeyboardEvent) => {
      if (document.querySelector(".modale-fond, .capture-fond")) return;
      const dansChamp = e.target instanceof Element && !!e.target.closest("input, textarea, select");
      if (e.key === "Escape") {
        e.preventDefault();
        if (note !== null) setNote(null);
        else f.reduire();
        return;
      }
      if (dansChamp || e.ctrlKey || e.altKey || e.metaKey || !s) return;
      if (e.key === "i" || e.key === "I") {
        e.preventDefault();
        setNote("");
      } else if (e.key === " ") {
        e.preventDefault();
        if (enPause) f.reprendre();
        else f.pause();
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [f, s, enPause, note]);

  useEffect(() => {
    if (note !== null) champNote.current?.focus();
  }, [note]);

  // Le focus clavier entre dans le calque à l'ouverture.
  useEffect(() => {
    if (f.calque === "ouvert") calqueRef.current?.querySelector<HTMLElement>(".focus-contenu :is(button, select, input)")?.focus();
  }, [f.calque, f.ecran.type, s?.id]);

  if (f.calque === "ferme") return null;

  if (f.calque === "reduit") {
    if (!s) return null;
    return (
      <button className="focus-pastille" onClick={() => f.ouvrir()} aria-label={ft.rouvrir(chrono(restant))} title={ft.rouvrir(chrono(restant))}>
        <Anneau part={restant / (s.duree_prevue_min * 60)} taille={22} epaisseur={10} />
        <span className="focus-pastille-temps">{enPause ? ft.enPause : chrono(restant)}</span>
      </button>
    );
  }

  function validerNote(e: FormEvent) {
    e.preventDefault();
    f.interruption(note ?? "");
    setNote(null);
  }

  let contenu;
  if (s) {
    contenu = (
      <>
        <p className="intitule">{ft.titre}</p>
        <h1 className="focus-titre">{tache?.titre ?? ft.sansTache}</h1>
        <div className="focus-cadran">
          <Anneau part={restant / (s.duree_prevue_min * 60)} taille={280} epaisseur={2.4} />
          <div className="focus-temps">
            <span className="focus-chiffres">{chrono(restant)}</span>
            <span className="intitule">{enPause ? ft.enPause : ft.restant}</span>
          </div>
        </div>
        <div className="focus-commandes">
          {enPause ? (
            <button className="bouton bouton-principal" onClick={f.reprendre}>
              {ft.reprendre}
            </button>
          ) : (
            <button className="bouton" onClick={f.pause}>
              {ft.pause}
            </button>
          )}
          <button className="bouton" onClick={() => setNote("")}>
            {ft.interruption}
            {s.interruptions > 0 && <span className="compteur">{s.interruptions}</span>}
          </button>
          <button className="bouton" onClick={() => f.terminer("terminee")}>
            {ft.terminer}
          </button>
          <button className="bouton bouton-danger-discret" onClick={() => f.terminer("arretee")}>
            {ft.arreter}
          </button>
        </div>
        {note !== null && (
          <form className="focus-note" onSubmit={validerNote}>
            <input ref={champNote} value={note} maxLength={200} placeholder={ft.noteInterruption} onChange={(e) => setNote(e.target.value)} aria-label={ft.noteInterruption} />
          </form>
        )}
        <p className="texte-pale petit focus-aide">{ft.aideClavier}</p>
      </>
    );
  } else if (f.ecran.type === "fin") {
    const fin = f.ecran.session;
    const titre = fin.tache_id ? (taches.find((x) => x.id === fin.tache_id)?.titre ?? "") : "";
    const tacheFin = fin.tache_id ? taches.find((x) => x.id === fin.tache_id) : undefined;
    contenu = (
      <>
        <p className="intitule">{fin.resultat === "arretee" ? ft.finArretee : ft.titre}</p>
        <h1 className="focus-titre">{ft.fin(dureeLisible(fin.duree_reelle_min ?? 0), titre)}</h1>
        {fin.interruptions > 0 && <p className="texte-doux">{ft.interruptions(fin.interruptions)}</p>}
        <div className="focus-commandes">
          {tacheFin && tacheFin.statut !== "termine" && (
            <button
              className="bouton bouton-principal"
              onClick={() => {
                deplacerTache(tacheFin, "termine");
                f.fermer();
              }}
            >
              {ft.tacheTerminee}
            </button>
          )}
          <button className="bouton" onClick={() => f.commencerPause(fin.pause_prevue_min || 5)}>
            {ft.pauseCourte(fin.pause_prevue_min || 5)}
          </button>
          <button className="bouton" onClick={() => f.demarrer(fin.tache_id, fin.duree_prevue_min, fin.pause_prevue_min)}>
            {ft.encore}
          </button>
          <button className="bouton bouton-lien" onClick={f.fermer}>
            {ft.fermer}
          </button>
        </div>
      </>
    );
  } else if (f.ecran.type === "pause") {
    const p = f.ecran;
    const reste = Math.max(0, p.finMs / 1000 - maintenant);
    contenu = (
      <>
        <p className="intitule">{ft.pauseEnCours}</p>
        <div className="focus-cadran">
          <Anneau part={reste / (p.pauseMin * 60)} taille={220} epaisseur={2.4} />
          <div className="focus-temps">
            <span className="focus-chiffres">{chrono(reste)}</span>
          </div>
        </div>
        {pauseFinie && <p className="texte-doux">{ft.pauseFinie}</p>}
        <div className="focus-commandes">
          <button className="bouton bouton-principal" onClick={() => f.demarrer(p.tacheId, p.duree, p.pauseMin)}>
            {pauseFinie ? ft.encore : ft.passerPause}
          </button>
          <button className="bouton bouton-lien" onClick={f.fermer}>
            {ft.fermer}
          </button>
        </div>
      </>
    );
  } else {
    contenu = <ChoixFocus tacheInitiale={f.ecran.tacheId} />;
  }

  return (
    <div className="focus-calque" role="dialog" aria-modal="true" aria-label={ft.titre} ref={calqueRef}>
      <button className="bouton-icone focus-reduire" onClick={f.reduire} aria-label={ft.reduire} title={ft.reduire}>
        ×
      </button>
      <div className="focus-contenu">{contenu}</div>
    </div>
  );
}

/** Choix avant de commencer : tâche (facultative) et durée. */
function ChoixFocus({ tacheInitiale }: { tacheInitiale: number | null }) {
  const { t } = useApp();
  const { taches, jour } = useDonnees();
  const f = useFocus();
  const ft = t.focus;
  const [tacheId, setTacheId] = useState<number | null>(tacheInitiale);
  const [choix, setChoix] = useState<number | "perso">(0);
  const [duree, setDuree] = useState(30);
  const [pauseMin, setPauseMin] = useState(5);
  // Tâches proposées : à faire, celles du jour d'abord.
  const proposees = taches
    .filter((x) => x.statut !== "termine" || x.id === tacheInitiale)
    .sort((a, b) => Number(b.jour_planifie === jour) - Number(a.jour_planifie === jour) || a.position - b.position);
  const tache = taches.find((x) => x.id === tacheId);

  function commencer(e: FormEvent) {
    e.preventDefault();
    const d = choix === "perso" ? { duree, pause: pauseMin } : DUREES[choix];
    f.demarrer(tacheId, d.duree, d.pause);
  }

  return (
    <form className="focus-choix" onSubmit={commencer}>
      <p className="intitule">{ft.titre}</p>
      <h1 className="focus-titre">{tache?.titre ?? ft.sansTache}</h1>
      <label className="champ">
        <span>{ft.tache}</span>
        <select value={tacheId ?? ""} onChange={(e) => setTacheId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{ft.aucuneTache}</option>
          {proposees.map((x) => (
            <option key={x.id} value={x.id}>
              {x.titre}
            </option>
          ))}
        </select>
      </label>
      <div className="champ" role="group" aria-label={ft.duree}>
        <span>{ft.duree}</span>
        <div className="segments">
          {DUREES.map((d, i) => (
            <button type="button" key={d.duree} className={choix === i ? "actif" : ""} aria-pressed={choix === i} onClick={() => setChoix(i)}>
              {d.duree} / {d.pause}
            </button>
          ))}
          <button type="button" className={choix === "perso" ? "actif" : ""} aria-pressed={choix === "perso"} onClick={() => setChoix("perso")}>
            {ft.personnalisee}
          </button>
        </div>
      </div>
      {choix === "perso" && (
        <div className="focus-perso">
          <label className="champ">
            <span>{ft.minutesConcentration}</span>
            <input type="number" min={1} max={240} value={duree} onChange={(e) => setDuree(Number(e.target.value))} required />
          </label>
          <label className="champ">
            <span>{ft.minutesPause}</span>
            <input type="number" min={0} max={60} value={pauseMin} onChange={(e) => setPauseMin(Number(e.target.value))} required />
          </label>
        </div>
      )}
      <div className="focus-commandes">
        <button type="submit" className="bouton bouton-principal">
          {ft.commencer}
        </button>
      </div>
    </form>
  );
}
