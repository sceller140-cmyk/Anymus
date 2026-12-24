// Calcul du temps d'une session de Focus (étape 9), le même que dans src-tauri/src/focus.rs.
// Le temps vient toujours des horodatages (début, pauses, fin) : rien ne s'incrémente chaque seconde,
// donc il reste juste si l'app est réduite, si le PC se met en veille ou après un redémarrage.

/** Champs utiles au calcul (une SessionFocus de api.ts convient). */
export interface TempsFocus {
  debut: string;
  fin: string | null;
  duree_prevue_min: number;
  temps_pause_s: number;
  en_pause_depuis: string | null;
}

/** Secondes depuis 1970 d'un horodatage UTC « AAAA-MM-JJTHH:MM:SSZ » (NaN s'il est invalide). */
export function secondesDe(iso: string): number {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(iso) ? Date.parse(iso) / 1000 : NaN;
}

/** Secondes de concentration effective à l'instant `t` (secondes depuis 1970). */
export function secondesEffectives(s: TempsFocus, t: number): number {
  const debut = secondesDe(s.debut);
  if (Number.isNaN(debut)) return 0;
  const fin = s.fin ? secondesDe(s.fin) : NaN;
  const a = Number.isNaN(fin) ? t : Math.min(fin, t);
  const pause = s.en_pause_depuis ? Math.max(0, a - secondesDe(s.en_pause_depuis)) : 0;
  return Math.max(0, Math.floor(a - debut - s.temps_pause_s - pause));
}

/** Secondes restantes avant la fin prévue (0 quand le temps est écoulé). */
export function secondesRestantes(s: TempsFocus, t: number): number {
  return Math.max(0, s.duree_prevue_min * 60 - secondesEffectives(s, t));
}

/** « 24:59 », ou « 1:05:00 » au-delà d'une heure. */
export function chrono(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** « 45 min », « 1 h », « 1 h 15 ». */
export function dureeLisible(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** Lecture de « focus 25 », « focus 50 », « focus Rendre le TP » dans Ctrl K (null si ce n'en est pas). */
export function lireFocus(texte: string): { duree: number | null; titre: string } | null {
  const m = /^\s*focus(?:\s+(.*))?$/i.exec(texte);
  if (!m) return null;
  const reste = (m[1] ?? "").trim();
  const d = /^(\d{1,3})\s*(?:min|mn|m)?$/i.exec(reste);
  if (d) {
    const n = Number(d[1]);
    return n >= 1 && n <= 240 ? { duree: n, titre: "" } : null;
  }
  return { duree: null, titre: reste };
}
