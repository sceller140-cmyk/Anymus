// Petites barres « Tâche supprimée · Annuler » en bas de l'écran (5 secondes, en pause au survol).
// La suppression n'est envoyée à la base qu'à la fin du décompte.
import { useEffect, useRef, useState } from "react";
import { useApp } from "../contexte";
import { useDonnees, type Suppression } from "../magasin";

export function BarresAnnuler() {
  const { suppressions } = useDonnees();
  if (suppressions.length === 0) return null;
  return (
    <div className="barres-annuler" aria-live="polite">
      {suppressions.map((s) => (
        <BarreAnnuler key={s.cle} suppression={s} />
      ))}
    </div>
  );
}

function BarreAnnuler({ suppression }: { suppression: Suppression }) {
  const { t } = useApp();
  const { annulerSuppression, confirmerSuppression, delaiAnnuler } = useDonnees();
  const [enPause, setEnPause] = useState(false);
  const restant = useRef(delaiAnnuler);
  const debut = useRef(0);

  useEffect(() => {
    if (enPause) return;
    debut.current = Date.now();
    const id = setTimeout(() => confirmerSuppression(suppression.cle), restant.current);
    return () => {
      clearTimeout(id);
      restant.current = Math.max(0, restant.current - (Date.now() - debut.current));
    };
  }, [enPause, confirmerSuppression, suppression.cle]);

  return (
    <div
      className={`barre-annuler${enPause ? " en-pause" : ""}`}
      onMouseEnter={() => setEnPause(true)}
      onMouseLeave={() => setEnPause(false)}
      onFocus={() => setEnPause(true)}
      onBlur={() => setEnPause(false)}
      style={{ ["--duree" as string]: `${delaiAnnuler}ms` }}
    >
      <span className="barre-annuler-texte">
        {t.annuler.supprime[suppression.type]}
        <span className="texte-doux"> · {suppression.titre}</span>
      </span>
      <button className="bouton bouton-lien" onClick={() => annulerSuppression(suppression.cle)}>
        {t.commun.annuler}
      </button>
      <span className="barre-annuler-decompte" aria-hidden="true" />
    </div>
  );
}
