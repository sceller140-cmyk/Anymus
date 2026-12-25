// Barre de titre intégrée (V2.5, étape 11) : la fenêtre n'a plus de cadre Windows. La barre est une
// zone de glissement (double-clic pour agrandir, accrochage Windows conservé) avec les boutons
// réduire, agrandir et fermer dessinés dans le style d'Anymus.
import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useApp } from "../contexte";

function fenetre() {
  try {
    return getCurrentWindow();
  } catch {
    return null;
  }
}

export function BarreTitre() {
  const { t } = useApp();
  const f = t.fenetre;
  const [agrandie, setAgrandie] = useState(false);

  useEffect(() => {
    const w = fenetre();
    if (!w) return;
    let fin: (() => void) | undefined;
    const lire = () => w.isMaximized().then(setAgrandie).catch(() => {});
    lire();
    w.onResized(lire)
      .then((f) => (fin = f))
      .catch(() => {});
    return () => fin?.();
  }, []);

  return (
    <div className="barre-titre" data-tauri-drag-region>
      <div className="barre-titre-boutons">
        <button className="bouton-fenetre" onClick={() => fenetre()?.minimize()} aria-label={f.reduire} title={f.reduire}>
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            <path d="M1 5.5h8" />
          </svg>
        </button>
        <button
          className="bouton-fenetre"
          onClick={() => fenetre()?.toggleMaximize()}
          aria-label={agrandie ? f.restaurer : f.agrandir}
          title={agrandie ? f.restaurer : f.agrandir}
        >
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            {agrandie ? <path d="M2.5 3.5h4v4h-4zM3.5 3.5V2.5h4v4h-1" /> : <path d="M1.5 1.5h7v7h-7z" />}
          </svg>
        </button>
        <button className="bouton-fenetre fermer" onClick={() => fenetre()?.close()} aria-label={f.fermer} title={f.fermer}>
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
