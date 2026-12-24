// Règles du Bilan côté interface (étape 10) : quand proposer la revue, quelle semaine elle prépare,
// quelles tâches « glissent ». Les chiffres et observations, eux, sont calculés par la partie Rust.
import { ajouterJours, debutSemaine } from "./dates.ts";

/** Le lundi de la semaine que la revue prépare : celui d'aujourd'hui le lundi matin, sinon le suivant. */
export function lundiDeLaRevue(jour: string, heure: number): string {
  const lundi = debutSemaine(jour);
  return lundi === jour && heure < 12 ? lundi : ajouterJours(lundi, 7);
}

/** La revue est proposée du dimanche 17 h au lundi midi (heure de Douala). */
export function momentDeLaRevue(jour: string, heure: number): boolean {
  const rang = (new Date(`${jour}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lundi
  return (rang === 6 && heure >= 17) || (rang === 0 && heure < 12);
}

/** Une tâche qui glisse : en retard (échéance ou jour prévu passés) ou reportée deux fois au moins. */
export function glisse(
  x: { statut: string; nb_reports: number; echeance: string | null; jour_planifie: string | null },
  jour: string,
): boolean {
  if (x.statut === "termine") return false;
  return x.nb_reports >= 2 || (!!x.echeance && x.echeance < jour) || (!!x.jour_planifie && x.jour_planifie < jour);
}
