// Transitions de zoom entre les vues, avec l'API View Transitions (disponible dans WebView2).
// Vers un horizon plus large (Jour → Semaine → Cap), l'ancienne vue recule et la nouvelle arrive
// de plus près ; vers un horizon plus proche, l'inverse. Sans l'API, ou si Windows demande moins
// d'animations, la vue change sans animation.
import { flushSync } from "react-dom";

export type SensZoom = "large" | "proche";

interface DocumentAvecTransitions {
  startViewTransition?: (maj: () => void) => { finished: Promise<void> };
}

export function changerAvecZoom(sens: SensZoom | null, maj: () => void) {
  const doc = document as unknown as DocumentAvecTransitions;
  const moinsDAnimations = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!sens || moinsDAnimations || typeof doc.startViewTransition !== "function") {
    maj();
    return;
  }
  const racine = document.documentElement;
  racine.dataset.zoom = sens;
  const transition = doc.startViewTransition.call(document, () => flushSync(maj));
  transition.finished.finally(() => {
    if (racine.dataset.zoom === sens) delete racine.dataset.zoom;
  });
}

/**
 * Focus (étape 9) : la ligne de la tâche s'agrandit jusqu'à remplir la fenêtre et devient le calque.
 * La ligne et le calque partagent le view-transition-name « focus-zone » le temps de la transition.
 */
export function agrandirEnFocus(ligne: HTMLElement | null, maj: () => void) {
  const doc = document as unknown as DocumentAvecTransitions;
  const moinsDAnimations = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!ligne || moinsDAnimations || typeof doc.startViewTransition !== "function") {
    maj();
    return;
  }
  ligne.style.setProperty("view-transition-name", "focus-zone");
  doc.startViewTransition.call(document, () => {
    ligne.style.removeProperty("view-transition-name");
    flushSync(maj);
  });
}
