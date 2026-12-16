// Fenêtre modale réutilisable (formulaires, confirmations). Échap ou clic à l'extérieur pour fermer.
import { useEffect, type ReactNode } from "react";
import { useApp } from "../contexte";

interface Props {
  titre: string;
  onFermer: () => void;
  children: ReactNode;
  largeur?: number;
}

export function Modale({ titre, onFermer, children, largeur = 520 }: Props) {
  const { t } = useApp();

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);

  return (
    <div className="modale-fond" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="modale" role="dialog" aria-modal="true" aria-label={titre} style={{ maxWidth: largeur }}>
        <header className="modale-entete">
          <h2>{titre}</h2>
          <button className="bouton-icone" onClick={onFermer} aria-label={t.commun.fermer} title={t.commun.fermer}>
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

interface PropsConfirmation {
  titre: string;
  message: ReactNode;
  libelleConfirmer: string;
  danger?: boolean;
  onConfirmer: () => void;
  onAnnuler: () => void;
}

export function Confirmation({ titre, message, libelleConfirmer, danger, onConfirmer, onAnnuler }: PropsConfirmation) {
  const { t } = useApp();
  return (
    <Modale titre={titre} onFermer={onAnnuler} largeur={460}>
      <div className="modale-corps">{message}</div>
      <footer className="modale-pied">
        <button className="bouton" onClick={onAnnuler}>
          {t.commun.annuler}
        </button>
        <button className={danger ? "bouton bouton-danger" : "bouton bouton-principal"} onClick={onConfirmer} autoFocus>
          {libelleConfirmer}
        </button>
      </footer>
    </Modale>
  );
}
