// Bouton « Focus » qui apparaît au survol d'une tâche (vues Jour, Semaine et Cap, étape 9).
// La ligne de la tâche s'agrandit en calque Focus (View Transitions), la tâche déjà choisie.
import { useApp } from "../contexte";
import { useFocus } from "../focus";
import { agrandirEnFocus } from "../lib/transition";
import type { Tache } from "../lib/api";

export function BoutonFocus({ tache }: { tache: Tache }) {
  const { t } = useApp();
  const f = useFocus();
  if (tache.statut === "termine") return null;
  const libelle = t.focus.lancerSur(tache.titre);
  return (
    <button
      type="button"
      className="bouton-focus"
      onClick={(e) => {
        e.stopPropagation();
        const ligne = e.currentTarget.closest<HTMLElement>("li, article");
        agrandirEnFocus(ligne, () => f.ouvrir(tache.id));
      }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={libelle}
      title={libelle}
    >
      {t.focus.lancer}
    </button>
  );
}
