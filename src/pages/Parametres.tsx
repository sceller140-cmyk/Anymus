// Paramètres : prénom, couleur d'accent, données d'exemple, export / import JSON, sauvegardes.
import { useCallback, useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { COULEURS_ACCENT, accentValide, useApp } from "../contexte";
import { REGLAGES_ANIMATIONS, reglageAnimations } from "../lib/mouvement";
import { ACCENTS, api, type InfosApp, type ResumeDemo, type ResumeImport } from "../lib/api";
import { formaterInstant, horodatageFichier } from "../lib/dates";
import { Confirmation } from "../composants/Modale";
import { useDonnees } from "../magasin";

export function Parametres() {
  const { t, parametres, definirParametre, rechargerParametres, messageErreur, notifier } = useApp();
  const { recharger, abandonnerSuppressions } = useDonnees();
  const [infos, setInfos] = useState<InfosApp | null>(null);
  const [demo, setDemo] = useState<ResumeDemo | null>(null);
  const [prenom, setPrenom] = useState(parametres.prenom ?? "");
  const [confirmerDemo, setConfirmerDemo] = useState(false);
  const [importEnAttente, setImportEnAttente] = useState<{ chemin: string; resume: ResumeImport } | null>(null);

  const charger = useCallback(async () => {
    try {
      const [i, d] = await Promise.all([api.infos(), api.demoCompter()]);
      setInfos(i);
      setDemo(d);
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }, [messageErreur, notifier]);

  useEffect(() => {
    charger();
  }, [charger]);

  useEffect(() => setPrenom(parametres.prenom ?? ""), [parametres.prenom]);

  const accentActuel = accentValide(parametres.accent);
  const animations = reglageAnimations(parametres.animations);

  async function effacerDemo() {
    setConfirmerDemo(false);
    try {
      await api.demoEffacer();
      await Promise.all([rechargerParametres(), recharger()]);
      await charger();
      notifier(t.parametres.exemplesEffaces);
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function exporter() {
    try {
      const chemin = await save({
        defaultPath: `anymus-export_${horodatageFichier()}.json`,
        filters: [{ name: t.parametres.filtreJson, extensions: ["json"] }],
      });
      if (!chemin) return; // annulé
      await api.exporter(chemin);
      notifier(t.parametres.exportReussi(chemin));
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function choisirImport() {
    try {
      const chemin = await open({
        multiple: false,
        directory: false,
        filters: [{ name: t.parametres.filtreJson, extensions: ["json"] }],
      });
      if (!chemin || Array.isArray(chemin)) return;
      const resume = await api.importApercu(chemin);
      setImportEnAttente({ chemin, resume });
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  async function appliquerImport() {
    if (!importEnAttente) return;
    const { chemin } = importEnAttente;
    setImportEnAttente(null);
    abandonnerSuppressions();
    try {
      await api.importAppliquer(chemin);
      await Promise.all([rechargerParametres(), recharger()]);
      await charger();
      notifier(t.parametres.importReussi);
    } catch (e) {
      notifier(messageErreur(e), "erreur");
    }
  }

  const p = t.parametres;
  return (
    <div className="page parametres">
      <header className="page-entete">
        <h1>{p.titre}</h1>
      </header>

      <section className="carte">
        <h2>{p.apparence}</h2>
        <div className="reglage">
          <label className="reglage-libelle" htmlFor="prenom">
            {p.prenom}
          </label>
          <input
            id="prenom"
            value={prenom}
            maxLength={60}
            onChange={(e) => setPrenom(e.target.value)}
            onBlur={async () => {
              if (prenom.trim() !== (parametres.prenom ?? "") && (await definirParametre("prenom", prenom)))
                notifier(p.enregistre);
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <div className="reglage">
          <span className="reglage-libelle">{p.accent}</span>
          <div className="nuancier">
            {ACCENTS.map((a) => (
              <button
                key={a}
                className={`pastille-couleur${accentActuel === a ? " actif" : ""}`}
                style={{ background: `linear-gradient(135deg, ${COULEURS_ACCENT[a].clair}, ${COULEURS_ACCENT[a].fonce})` }}
                title={p.accents[a]}
                aria-label={p.accents[a]}
                aria-pressed={accentActuel === a}
                onClick={() => definirParametre("accent", a)}
              />
            ))}
            <span className="texte-doux">{p.accents[accentActuel as keyof typeof p.accents]}</span>
          </div>
        </div>
        <div className="reglage">
          <span className="reglage-libelle">{p.animations}</span>
          <div>
            <div className="segments" role="group" aria-label={p.animations}>
              {REGLAGES_ANIMATIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={animations === r ? "actif" : ""}
                  aria-pressed={animations === r}
                  onClick={() => definirParametre("animations", r)}
                >
                  {p.animationsChoix[r]}
                </button>
              ))}
            </div>
            <p className="texte-doux petit">{p.animationsAide[animations]}</p>
          </div>
        </div>
      </section>

      <section className="carte">
        <h2>{p.exemples}</h2>
        {demo && (demo.taches || demo.evenements || demo.objectif) ? (
          <div className="reglage">
            <p>{p.exemplesTexte(demo.taches, demo.evenements, demo.objectif)}</p>
            <button className="bouton bouton-danger-discret" onClick={() => setConfirmerDemo(true)}>
              {p.exemplesEffacer}
            </button>
          </div>
        ) : (
          <p className="texte-doux">{p.exemplesAucun}</p>
        )}
      </section>

      <section className="carte">
        <h2>{p.sauvegarde}</h2>
        <p className="texte-doux">{p.sauvegardeTexte}</p>
        <div className="actions-ligne gauche">
          <button className="bouton bouton-principal" onClick={exporter}>
            {p.exporter}
          </button>
          <button className="bouton" onClick={choisirImport}>
            {p.importer}
          </button>
        </div>
      </section>

      <section className="carte">
        <h2>{p.auto}</h2>
        <p className="texte-doux">{p.autoTexte}</p>
        {infos && (
          <dl className="infos">
            <dt>{p.derniereSauvegarde}</dt>
            <dd>{infos.sauvegardes[0] ?? p.aucuneSauvegarde}</dd>
            <dt>{p.dossierSauvegardes}</dt>
            <dd className="chemin">{infos.dossier_sauvegardes}</dd>
            <dt>{p.dossierDonnees}</dt>
            <dd className="chemin">{infos.dossier_donnees}</dd>
            <dt>{p.version}</dt>
            <dd>{infos.version}</dd>
          </dl>
        )}
      </section>

      {confirmerDemo && (
        <Confirmation
          titre={p.exemplesEffacer}
          message={<p>{p.exemplesConfirmer}</p>}
          libelleConfirmer={p.exemplesEffacer}
          danger
          onAnnuler={() => setConfirmerDemo(false)}
          onConfirmer={effacerDemo}
        />
      )}

      {importEnAttente && (
        <Confirmation
          titre={p.importTitre}
          message={
            <>
              <p>
                {p.importResume(importEnAttente.resume, formaterInstant(importEnAttente.resume.exporte_le, t.locale))}
              </p>
              {importEnAttente.resume.habitudes === 0 && <p className="texte-doux">{p.importV1}</p>}
              <p className="avertissement">{p.importAvertissement}</p>
            </>
          }
          libelleConfirmer={p.importRemplacer}
          danger
          onAnnuler={() => setImportEnAttente(null)}
          onConfirmer={appliquerImport}
        />
      )}
    </div>
  );
}
