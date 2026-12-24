// Écran des modules pas encore développés (clairement indiqué, sans bouton factice).
import { useApp } from "../contexte";
import { Icone } from "../composants/Icone";
import type { ModuleAVenir } from "../navigation";

export function BientotDisponible({ page, version }: { page: ModuleAVenir; version: string }) {
  const { t } = useApp();
  return (
    <div className="page bientot">
      <div className="bientot-contenu">
        <span className="bientot-icone">
          <Icone nom={page} taille={40} />
        </span>
        <h1>{t.bientot.titre(t.nav[page])}</h1>
        <p className="texte-doux">{t.bientot.texte}</p>
        <p className="etiquette">{t.bientot.version(version)}</p>
      </div>
    </div>
  );
}
