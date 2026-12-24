// Nombre qui glisse jusqu'à sa nouvelle valeur, à la hausse comme à la baisse (vue Jour, Bilan) :
// lent au départ, rapide au milieu, doux à l'arrivée (courbe standard de Material Design, 600 ms).
import { useEffect, useRef, useState } from "react";
import { courbeStandard, moinsDAnimations } from "./mouvement";

// `initiale` : valeur de départ au premier affichage (0 pour que le Bilan monte en arrivant).
export function useCompteur(cible: number, duree = 600, initiale = cible): number {
  const [valeur, setValeur] = useState(initiale);
  const depart = useRef(initiale);
  useEffect(() => {
    const de = depart.current;
    if (de === cible || moinsDAnimations()) {
      depart.current = cible;
      setValeur(cible);
      return;
    }
    const debut = performance.now();
    let id = 0;
    const pas = (t: number) => {
      const p = Math.min(1, (t - debut) / duree);
      const v = de + (cible - de) * courbeStandard(p);
      depart.current = v;
      setValeur(v);
      if (p < 1) id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [cible, duree]);
  return valeur;
}
