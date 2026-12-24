// Petites barres en bas de l'écran, 5 secondes (décompte en pause au survol) :
// - « Tâche supprimée · Annuler » : la suppression n'est envoyée à la base qu'à la fin du décompte ;
// - « Ajoutée à vendredi · Annuler » (capture rapide) : Annuler retire ce qui vient d'être créé.
import { useEffect, useRef, useState } from "react";
import { useApp } from "../contexte";
import { useDonnees } from "../magasin";

export function BarresAnnuler() {
  const { t } = useApp();
  const { suppressions, annulerSuppression, confirmerSuppression, annonces, retirerAnnonce } = useDonnees();
  if (suppressions.length === 0 && annonces.length === 0) return null;
  return (
    <div className="barres-annuler" aria-live="polite">
      {suppressions.map((s) => (
        <BarreAnnuler
          key={s.cle}
          texte={t.annuler.supprime[s.type]}
          detail={s.titre}
          onAnnuler={() => annulerSuppression(s.cle)}
          onFin={() => confirmerSuppression(s.cle)}
        />
      ))}
      {annonces.map((a) => (
        <BarreAnnuler
          key={a.cle}
          texte={a.texte}
          onAnnuler={() => {
            retirerAnnonce(a.cle);
            a.annuler();
          }}
          onFin={() => retirerAnnonce(a.cle)}
        />
      ))}
    </div>
  );
}

function BarreAnnuler(p: { texte: string; detail?: string; onAnnuler: () => void; onFin: () => void }) {
  const { t } = useApp();
  const { delaiAnnuler } = useDonnees();
  const [enPause, setEnPause] = useState(false);
  const restant = useRef(delaiAnnuler);
  const debut = useRef(0);
  const fin = useRef(p.onFin);
  fin.current = p.onFin;

  useEffect(() => {
    if (enPause) return;
    debut.current = Date.now();
    const id = setTimeout(() => fin.current(), restant.current);
    return () => {
      clearTimeout(id);
      restant.current = Math.max(0, restant.current - (Date.now() - debut.current));
    };
  }, [enPause]);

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
        {p.texte}
        {p.detail && <span className="texte-doux"> · {p.detail}</span>}
      </span>
      <button className="bouton bouton-lien" onClick={p.onAnnuler}>
        {t.commun.annuler}
      </button>
      <span className="barre-annuler-decompte" aria-hidden="true" />
    </div>
  );
}
