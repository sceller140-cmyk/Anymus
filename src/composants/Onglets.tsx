// Onglets en haut d'une vue qui regroupe deux anciennes pages (Semaine, Cap).
import { useRef } from "react";

export function Onglets<T extends string>({
  libelle,
  onglets,
  actif,
  onChoisir,
}: {
  libelle: string;
  onglets: { id: T; nom: string }[];
  actif: T;
  onChoisir: (id: T) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // Flèches gauche et droite : passer d'un onglet à l'autre (comportement standard des onglets).
  const auClavier = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const j = (i + (e.key === "ArrowRight" ? 1 : onglets.length - 1)) % onglets.length;
    onChoisir(onglets[j].id);
    refs.current[j]?.focus();
  };
  return (
    <div className="onglets-vue" role="tablist" aria-label={libelle}>
      {onglets.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          aria-selected={actif === o.id}
          tabIndex={actif === o.id ? 0 : -1}
          className={actif === o.id ? "actif" : ""}
          onClick={() => onChoisir(o.id)}
          onKeyDown={(e) => auClavier(e, i)}
        >
          {o.nom}
        </button>
      ))}
    </div>
  );
}
