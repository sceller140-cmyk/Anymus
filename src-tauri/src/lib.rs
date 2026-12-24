//! Partie native d'Anymus : ouvre la base SQLite au démarrage et expose
//! des commandes que l'interface (React) appelle avec `invoke`.

mod bilan;
mod db;
mod export;
mod focus;
mod habitudes;
mod jours;
mod journees;
mod modele;
mod objectifs;

use db::Chemins;
use focus::{SessionFocus, TotauxFocus};
use habitudes::{Habitude, HabitudeSuivie, SaisieHabitude};
use objectifs::{Etape, Objectif, ObjectifDetaille, SaisieObjectif};
use journees::Journee;
use modele::{Evenement, ResumeDemo, SaisieEvenement, SaisieTache, Tache};
use rusqlite::Connection;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};

/// Windows : la barre des tâches affiche la « grande » icône de la fenêtre. Tauri ne pose que la
/// petite ; sans la grande, Windows reprend l'icône du programme gardée dans son cache, qui peut
/// rester l'ancienne après un changement de logo. On pose donc la grande icône nous-mêmes, en la
/// lisant dans les ressources du programme (identifiant 32512, mis par tauri-build).
#[cfg(windows)]
mod icone_windows {
    use std::ffi::c_void;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn LoadImageW(inst: *mut c_void, nom: *const u16, genre: u32, cx: i32, cy: i32, options: u32) -> *mut c_void;
        fn SendMessageW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetModuleHandleW(nom: *const u16) -> *mut c_void;
    }

    const IMAGE_ICON: u32 = 1;
    const LR_DEFAULTSIZE: u32 = 0x40;
    const WM_SETICON: u32 = 0x80;
    const ICON_BIG: usize = 1;
    const ID_ICONE: usize = 32512;

    pub fn poser_grande_icone(hwnd: isize) {
        unsafe {
            let module = GetModuleHandleW(std::ptr::null());
            let icone = LoadImageW(module, ID_ICONE as *const u16, IMAGE_ICON, 0, 0, LR_DEFAULTSIZE);
            if !icone.is_null() {
                SendMessageW(hwnd, WM_SETICON, ICON_BIG, icone as isize);
            }
        }
    }
}

/// État partagé : la connexion à la base et les chemins.
struct Etat {
    conn: Mutex<Connection>,
    chemins: Chemins,
}

type Res<T> = Result<T, String>;

fn avec<T>(etat: &State<Etat>, f: impl FnOnce(&mut Connection) -> Res<T>) -> Res<T> {
    let mut conn = etat.conn.lock().map_err(|_| "base_verrouillee".to_string())?;
    f(&mut conn)
}

#[derive(Serialize)]
struct InfosApp {
    version: String,
    dossier_donnees: String,
    dossier_sauvegardes: String,
    sauvegardes: Vec<String>,
}

#[tauri::command]
fn infos_app(etat: State<Etat>) -> InfosApp {
    InfosApp {
        version: env!("CARGO_PKG_VERSION").to_string(),
        dossier_donnees: etat
            .chemins
            .base
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        dossier_sauvegardes: etat.chemins.sauvegardes.to_string_lossy().to_string(),
        sauvegardes: db::lister_sauvegardes(&etat.chemins.sauvegardes),
    }
}

// ----- Tâches -----

#[tauri::command]
fn taches_lister(etat: State<Etat>) -> Res<Vec<Tache>> {
    avec(&etat, |c| modele::lister_taches(c))
}

#[tauri::command]
fn tache_creer(etat: State<Etat>, saisie: SaisieTache) -> Res<Tache> {
    avec(&etat, |c| modele::creer_tache(c, &saisie))
}

#[tauri::command]
fn tache_modifier(etat: State<Etat>, id: i64, saisie: SaisieTache) -> Res<Tache> {
    avec(&etat, |c| modele::modifier_tache(c, id, &saisie))
}

#[tauri::command]
fn tache_deplacer(etat: State<Etat>, id: i64, statut: String) -> Res<Tache> {
    avec(&etat, |c| modele::deplacer_tache(c, id, &statut))
}

#[tauri::command]
fn tache_planifier(etat: State<Etat>, id: i64, jour: Option<String>, rang: Option<i64>) -> Res<Tache> {
    avec(&etat, |c| modele::planifier_tache(c, id, jour, rang))
}

#[tauri::command]
fn tache_supprimer(etat: State<Etat>, id: i64) -> Res<()> {
    avec(&etat, |c| modele::supprimer_tache(c, id))
}

// ----- Événements -----

#[tauri::command]
fn evenements_lister(etat: State<Etat>) -> Res<Vec<Evenement>> {
    avec(&etat, |c| modele::lister_evenements(c))
}

#[tauri::command]
fn evenement_creer(etat: State<Etat>, saisie: SaisieEvenement) -> Res<Evenement> {
    avec(&etat, |c| modele::creer_evenement(c, &saisie))
}

#[tauri::command]
fn evenement_modifier(etat: State<Etat>, id: i64, saisie: SaisieEvenement) -> Res<Evenement> {
    avec(&etat, |c| modele::modifier_evenement(c, id, &saisie))
}

#[tauri::command]
fn evenement_supprimer(etat: State<Etat>, id: i64) -> Res<()> {
    avec(&etat, |c| modele::supprimer_evenement(c, id))
}

// ----- Journées (V2.5, étape 5) -----

#[tauri::command]
fn journee_lire(etat: State<Etat>, date: String) -> Res<Journee> {
    avec(&etat, |c| journees::lire_journee(c, &date))
}

#[tauri::command]
fn journee_intention(etat: State<Etat>, date: String, intention: String) -> Res<Journee> {
    avec(&etat, |c| journees::definir_intention(c, &date, &intention))
}

#[tauri::command]
fn journee_rituel(etat: State<Etat>, date: String, moment: String) -> Res<Journee> {
    avec(&etat, |c| journees::marquer_rituel(c, &date, &moment))
}

// ----- Objectifs (V2) -----

#[tauri::command]
fn objectifs_lister(etat: State<Etat>) -> Res<Vec<ObjectifDetaille>> {
    avec(&etat, |c| objectifs::lister_objectifs(c))
}

#[tauri::command]
fn objectif_creer(etat: State<Etat>, saisie: SaisieObjectif) -> Res<Objectif> {
    avec(&etat, |c| objectifs::creer_objectif(c, &saisie))
}

#[tauri::command]
fn objectif_modifier(etat: State<Etat>, id: i64, saisie: SaisieObjectif) -> Res<Objectif> {
    avec(&etat, |c| objectifs::modifier_objectif(c, id, &saisie))
}

#[tauri::command]
fn objectif_supprimer(etat: State<Etat>, id: i64) -> Res<()> {
    avec(&etat, |c| objectifs::supprimer_objectif(c, id))
}

#[tauri::command]
fn etape_ajouter(etat: State<Etat>, objectif_id: i64, titre: String) -> Res<Etape> {
    avec(&etat, |c| objectifs::ajouter_etape(c, objectif_id, &titre))
}

#[tauri::command]
fn etape_modifier(etat: State<Etat>, id: i64, titre: String, faite: bool) -> Res<Etape> {
    avec(&etat, |c| objectifs::modifier_etape(c, id, &titre, faite))
}

#[tauri::command]
fn etape_supprimer(etat: State<Etat>, id: i64) -> Res<()> {
    avec(&etat, |c| objectifs::supprimer_etape(c, id))
}

// ----- Habitudes (V2) -----

#[tauri::command]
fn habitudes_lister(etat: State<Etat>, jour: String) -> Res<Vec<HabitudeSuivie>> {
    avec(&etat, |c| habitudes::lister_habitudes(c, &jour))
}

#[tauri::command]
fn habitude_creer(etat: State<Etat>, saisie: SaisieHabitude) -> Res<Habitude> {
    avec(&etat, |c| habitudes::creer_habitude(c, &saisie))
}

#[tauri::command]
fn habitude_modifier(etat: State<Etat>, id: i64, saisie: SaisieHabitude) -> Res<Habitude> {
    avec(&etat, |c| habitudes::modifier_habitude(c, id, &saisie))
}

#[tauri::command]
fn habitude_supprimer(etat: State<Etat>, id: i64) -> Res<()> {
    avec(&etat, |c| habitudes::supprimer_habitude(c, id))
}

/// Coche (`faite = true`) ou décoche une habitude pour une date ; jamais dans le futur
/// (« aujourd'hui » est calculé ici, en heure du Cameroun).
#[tauri::command]
fn habitude_cocher(etat: State<Etat>, id: i64, date: String, faite: bool) -> Res<()> {
    avec(&etat, |c| {
        let aujourdhui = jours::aujourdhui(c)?;
        habitudes::cocher(c, id, &date, faite, &aujourdhui)
    })
}

// ----- Paramètres et exemples -----

// ----- Focus (étape 9) -----

#[tauri::command]
fn focus_en_cours(etat: State<Etat>) -> Res<Option<SessionFocus>> {
    avec(&etat, |c| focus::session_en_cours(c))
}

#[tauri::command]
fn focus_demarrer(etat: State<Etat>, tache_id: Option<i64>, duree_min: i64, pause_min: i64) -> Res<SessionFocus> {
    avec(&etat, |c| focus::demarrer(c, tache_id, duree_min, pause_min, focus::maintenant()))
}

#[tauri::command]
fn focus_pause(etat: State<Etat>, id: i64) -> Res<SessionFocus> {
    avec(&etat, |c| focus::mettre_en_pause(c, id, focus::maintenant()))
}

#[tauri::command]
fn focus_reprendre(etat: State<Etat>, id: i64) -> Res<SessionFocus> {
    avec(&etat, |c| focus::reprendre(c, id, focus::maintenant()))
}

#[tauri::command]
fn focus_interruption(etat: State<Etat>, id: i64, note: String) -> Res<SessionFocus> {
    avec(&etat, |c| focus::interruption(c, id, &note, focus::maintenant()))
}

#[tauri::command]
fn focus_terminer(etat: State<Etat>, id: i64, resultat: String) -> Res<SessionFocus> {
    avec(&etat, |c| focus::terminer(c, id, &resultat, focus::maintenant()))
}

#[tauri::command]
fn focus_totaux(etat: State<Etat>, jour: String) -> Res<TotauxFocus> {
    avec(&etat, |c| focus::totaux(c, &jour))
}

#[tauri::command]
fn bilan_lire(etat: State<Etat>, jour: String) -> Res<bilan::Bilan> {
    avec(&etat, |c| {
        let aujourdhui = jours::aujourdhui(c)?;
        bilan::bilan(c, &jour, &aujourdhui)
    })
}

#[tauri::command]
fn revue_lire(etat: State<Etat>, lundi: String) -> Res<Option<bilan::Revue>> {
    avec(&etat, |c| bilan::lire_revue(c, &lundi))
}

#[tauri::command]
fn revue_enregistrer(etat: State<Etat>, lundi: String, choix: Vec<String>) -> Res<bilan::Revue> {
    avec(&etat, |c| bilan::enregistrer_revue(c, &lundi, &choix))
}

#[tauri::command]
fn parametres_lire(etat: State<Etat>) -> Res<BTreeMap<String, String>> {
    avec(&etat, |c| modele::lire_parametres(c))
}

#[tauri::command]
fn parametre_definir(etat: State<Etat>, cle: String, valeur: String) -> Res<()> {
    avec(&etat, |c| modele::definir_parametre(c, &cle, &valeur))
}

#[tauri::command]
fn demo_compter(etat: State<Etat>) -> Res<ResumeDemo> {
    avec(&etat, |c| modele::compter_demo(c))
}

#[tauri::command]
fn demo_effacer(etat: State<Etat>) -> Res<()> {
    avec(&etat, |c| modele::effacer_demo(c))
}

// ----- Export / import -----

#[tauri::command]
fn export_ecrire(etat: State<Etat>, chemin: String) -> Res<()> {
    avec(&etat, |c| export::exporter_vers(c, &PathBuf::from(&chemin)))
}

#[tauri::command]
fn import_apercu(chemin: String) -> Res<export::ResumeImport> {
    export::lire_sauvegarde(&PathBuf::from(&chemin)).map(|s| export::resumer(&s))
}

/// Remplace les données par celles du fichier, après une sauvegarde « avant-import ».
#[tauri::command]
fn import_appliquer(etat: State<Etat>, chemin: String) -> Res<()> {
    let s = export::lire_sauvegarde(&PathBuf::from(&chemin))?;
    let dossier = etat.chemins.sauvegardes.clone();
    avec(&etat, |c| {
        db::sauvegarder(c, &dossier, Some("avant-import"))?;
        export::importer(c, &s)
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dossier = app.path().app_data_dir()?;
            let chemins = Chemins::depuis_dossier(&dossier);
            let (conn, _) = db::ouvrir_au_demarrage(&chemins)?;
            app.manage(Etat {
                conn: Mutex::new(conn),
                chemins,
            });
            #[cfg(windows)]
            if let Some(fenetre) = app.get_webview_window("main") {
                if let Ok(hwnd) = fenetre.hwnd() {
                    icone_windows::poser_grande_icone(hwnd.0 as isize);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            infos_app,
            taches_lister,
            tache_creer,
            tache_modifier,
            tache_deplacer,
            tache_planifier,
            tache_supprimer,
            evenements_lister,
            evenement_creer,
            evenement_modifier,
            evenement_supprimer,
            journee_lire,
            journee_intention,
            journee_rituel,
            objectifs_lister,
            objectif_creer,
            objectif_modifier,
            objectif_supprimer,
            etape_ajouter,
            etape_modifier,
            etape_supprimer,
            habitudes_lister,
            habitude_creer,
            habitude_modifier,
            habitude_supprimer,
            habitude_cocher,
            focus_en_cours,
            focus_demarrer,
            focus_pause,
            focus_reprendre,
            focus_interruption,
            focus_terminer,
            focus_totaux,
            bilan_lire,
            revue_lire,
            revue_enregistrer,
            parametres_lire,
            parametre_definir,
            demo_compter,
            demo_effacer,
            export_ecrire,
            import_apercu,
            import_appliquer,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement d'Anymus");
}
