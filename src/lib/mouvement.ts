// Mouvement de l'interface : réglage « Animations » (toujours, suivre Windows, jamais) et courbes.
// Le réglage est posé sur <html data-animations="…"> par le contexte ; le CSS le lit aussi.

export type ReglageAnimations = "toujours" | "systeme" | "jamais";
export const REGLAGES_ANIMATIONS: ReglageAnimations[] = ["toujours", "systeme", "jamais"];

/** Par défaut : toujours (Clive veut voir les animations même si celles de Windows sont coupées). */
export function reglageAnimations(valeur: string | undefined): ReglageAnimations {
  return REGLAGES_ANIMATIONS.includes(valeur as ReglageAnimations) ? (valeur as ReglageAnimations) : "toujours";
}

/** Vrai quand l'interface doit se passer d'animations. */
export function moinsDAnimations(): boolean {
  const r = document.documentElement.dataset.animations;
  if (r === "jamais") return true;
  if (r === "systeme") return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return false;
}

/**
 * Courbe de Bézier cubique (comme cubic-bezier() en CSS) : progression du temps p (0 → 1)
 * vers la progression du mouvement. Résolue par Newton puis dichotomie.
 */
export function bezier(x1: number, y1: number, x2: number, y2: number): (p: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const x = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const y = (t: number) => ((ay * t + by) * t + cy) * t;
  return (p: number) => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let t = p;
    for (let i = 0; i < 8; i++) {
      const e = x(t) - p;
      if (Math.abs(e) < 1e-6) return y(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let a = 0, b = 1;
    t = p;
    while (b - a > 1e-6) {
      if (x(t) < p) a = t;
      else b = t;
      t = (a + b) / 2;
    }
    return y(t);
  };
}

/**
 * Courbe « standard » de Material Design (éléments qui changent sur place) : départ en douceur,
 * accélération au milieu, arrivée en douceur. La même que --courbe-standard dans variables.css.
 */
export const courbeStandard = bezier(0.4, 0, 0.2, 1);
