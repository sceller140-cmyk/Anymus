//! Base de données locale d'Anymus (SQLite).
//!
//! - Ouverture de la base et migrations versionnées (`PRAGMA user_version`).
//! - Sauvegarde automatique datée à chaque démarrage (les 7 dernières sont gardées).
//! - Données de démonstration injectées une seule fois, au tout premier lancement.

use rusqlite::{Connection, params};
use std::fs;
use std::path::{Path, PathBuf};

/// Version actuelle du schéma. À augmenter à chaque nouvelle migration.
pub const VERSION_SCHEMA: i32 = 4;

/// Nombre de sauvegardes automatiques conservées.
pub const SAUVEGARDES_GARDEES: usize = 7;

/// Horodatage UTC au format ISO, calculé par SQLite.
pub const SQL_MAINTENANT: &str = "strftime('%Y-%m-%dT%H:%M:%SZ','now')";

/// Conversion des priorités du jour en texte libre (V1/V2) en vraies tâches (V2.5, étape 5).
/// Chaque priorité non vide d'aujourd'hui ou d'un jour futur (heure du Cameroun) devient une tâche
/// planifiée ce jour-là, à ce rang parmi « les trois », terminée si elle était cochée ; elle est
/// alors retirée de `priorites_jour` pour ne jamais être convertie deux fois. Les priorités passées
/// restent dans la table comme historique. Utilisée par la migration 4 et par l'import JSON.
macro_rules! sql_conversion_priorites {
    () => {
        r#"
    INSERT INTO taches (titre, description, priorite, categorie, statut, position, cree_le, modifie_le,
                        termine_le, demo, jour_planifie, rang_du_jour)
    SELECT substr(trim(texte), 1, 200), '', 'normale', '',
           CASE WHEN faite THEN 'termine' ELSE 'a_faire' END,
           (SELECT COALESCE(MAX(position), -1) + 1 FROM taches),
           strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now'),
           CASE WHEN faite THEN strftime('%Y-%m-%dT%H:%M:%SZ','now') END,
           0, date, rang
    FROM priorites_jour
    WHERE date >= date('now','+1 hour') AND trim(texte) <> ''
    ORDER BY date, rang;
    DELETE FROM priorites_jour WHERE date >= date('now','+1 hour');
    "#
    };
}
pub const SQL_CONVERSION_PRIORITES: &str = sql_conversion_priorites!();

/// Migrations, dans l'ordre. La migration d'indice 0 amène le schéma en version 1, etc.
/// Ne jamais modifier une migration déjà livrée : en ajouter une nouvelle à la fin.
const MIGRATIONS: &[&str] = &[
    // Version 1 (V1) : tâches, événements, priorités du jour, paramètres.
    r#"
    CREATE TABLE taches (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        titre       TEXT    NOT NULL,
        description TEXT    NOT NULL DEFAULT '',
        priorite    TEXT    NOT NULL DEFAULT 'normale'
                    CHECK (priorite IN ('basse','normale','elevee','urgente')),
        echeance    TEXT,
        categorie   TEXT    NOT NULL DEFAULT '',
        statut      TEXT    NOT NULL DEFAULT 'a_faire'
                    CHECK (statut IN ('a_faire','en_cours','termine')),
        position    INTEGER NOT NULL DEFAULT 0,
        cree_le     TEXT    NOT NULL,
        modifie_le  TEXT    NOT NULL,
        termine_le  TEXT,
        demo        INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE evenements (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        titre       TEXT    NOT NULL,
        description TEXT    NOT NULL DEFAULT '',
        date        TEXT    NOT NULL,
        heure_debut TEXT,
        heure_fin   TEXT,
        cree_le     TEXT    NOT NULL,
        modifie_le  TEXT    NOT NULL,
        demo        INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_evenements_date ON evenements(date);
    CREATE TABLE priorites_jour (
        date  TEXT    NOT NULL,
        rang  INTEGER NOT NULL CHECK (rang BETWEEN 1 AND 3),
        texte TEXT    NOT NULL DEFAULT '',
        faite INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (date, rang)
    );
    CREATE TABLE parametres (
        cle    TEXT PRIMARY KEY,
        valeur TEXT NOT NULL
    );
    "#,
    // Version 2 (V2) : objectifs hiérarchiques, étapes, lien tâche → objectif, habitudes.
    // Aucune donnée existante n'est modifiée : on ajoute des tables et une colonne vide.
    r#"
    CREATE TABLE objectifs (
        id                   INTEGER PRIMARY KEY AUTOINCREMENT,
        parent_id            INTEGER REFERENCES objectifs(id) ON DELETE SET NULL,
        niveau               TEXT    NOT NULL
                             CHECK (niveau IN ('long_terme','annuel','mensuel','hebdomadaire')),
        titre                TEXT    NOT NULL,
        description          TEXT    NOT NULL DEFAULT '',
        date_debut           TEXT,
        date_fin             TEXT,
        statut               TEXT    NOT NULL DEFAULT 'en_cours'
                             CHECK (statut IN ('en_cours','en_pause','atteint','abandonne')),
        progression_manuelle INTEGER CHECK (progression_manuelle BETWEEN 0 AND 100),
        important            INTEGER NOT NULL DEFAULT 0,
        cree_le              TEXT    NOT NULL,
        modifie_le           TEXT    NOT NULL
    );
    CREATE INDEX idx_objectifs_parent ON objectifs(parent_id);
    CREATE TABLE etapes_objectif (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        objectif_id INTEGER NOT NULL REFERENCES objectifs(id) ON DELETE CASCADE,
        titre       TEXT    NOT NULL,
        faite       INTEGER NOT NULL DEFAULT 0,
        position    INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_etapes_objectif ON etapes_objectif(objectif_id);
    ALTER TABLE taches ADD COLUMN objectif_id INTEGER REFERENCES objectifs(id) ON DELETE SET NULL;
    CREATE INDEX idx_taches_objectif ON taches(objectif_id);
    CREATE TABLE habitudes (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        nom               TEXT    NOT NULL,
        objectif          TEXT    NOT NULL DEFAULT '',
        jours_par_semaine INTEGER NOT NULL DEFAULT 7 CHECK (jours_par_semaine BETWEEN 1 AND 7),
        position          INTEGER NOT NULL DEFAULT 0,
        depuis            TEXT    NOT NULL,
        cree_le           TEXT    NOT NULL,
        modifie_le        TEXT    NOT NULL
    );
    CREATE TABLE validations_habitude (
        habitude_id INTEGER NOT NULL REFERENCES habitudes(id) ON DELETE CASCADE,
        date        TEXT    NOT NULL,
        PRIMARY KEY (habitude_id, date)
    );
    "#,
    // Version 3 (V2.5, étape 1) : six accents ramenés à quatre (or, platine, jade, indigo).
    // Seule la valeur de la préférence change ; aucune autre donnée n'est touchée.
    r#"
    UPDATE parametres SET valeur = CASE valeur
        WHEN 'rouge'  THEN 'or'
        WHEN 'violet' THEN 'indigo'
        WHEN 'bleu'   THEN 'indigo'
        WHEN 'cyan'   THEN 'indigo'
        WHEN 'vert'   THEN 'jade'
        ELSE valeur END
    WHERE cle = 'accent';
    UPDATE parametres SET valeur = 'or'
    WHERE cle = 'accent' AND valeur NOT IN ('or','platine','jade','indigo');
    "#,
    // Version 4 (V2.5, étape 5) : vue Jour. Créneau, durée et rang parmi « les trois » sur les
    // tâches (tout est facultatif), table des journées (intention, rituels du matin et du soir),
    // puis conversion des priorités d'aujourd'hui et des jours futurs en tâches.
    concat!(
        r#"
    ALTER TABLE taches ADD COLUMN jour_planifie TEXT;
    ALTER TABLE taches ADD COLUMN heure_debut TEXT;
    ALTER TABLE taches ADD COLUMN heure_fin TEXT;
    ALTER TABLE taches ADD COLUMN duree_estimee_min INTEGER;
    ALTER TABLE taches ADD COLUMN rang_du_jour INTEGER CHECK (rang_du_jour BETWEEN 1 AND 3);
    CREATE INDEX idx_taches_jour ON taches(jour_planifie);
    CREATE TABLE journees (
        date          TEXT PRIMARY KEY,
        intention     TEXT NOT NULL DEFAULT '',
        matin_fait_le TEXT,
        soir_fait_le  TEXT
    );
    "#,
        sql_conversion_priorites!()
    ),
];

/// Chemins utilisés par l'application.
#[derive(Clone, Debug)]
pub struct Chemins {
    pub base: PathBuf,
    pub sauvegardes: PathBuf,
}

impl Chemins {
    pub fn depuis_dossier(dossier: &Path) -> Self {
        Chemins {
            base: dossier.join("anymus.db"),
            sauvegardes: dossier.join("sauvegardes"),
        }
    }
}

/// Date et heure locales (Afrique/Douala, UTC+1 sans heure d'été) pour nommer les fichiers.
fn horodatage_fichier(conn: &Connection) -> rusqlite::Result<String> {
    conn.query_row(
        "SELECT strftime('%Y-%m-%d_%H%M%S','now','+1 hour')",
        [],
        |r| r.get(0),
    )
}

/// Copie cohérente de la base ouverte vers le dossier des sauvegardes, puis rotation.
/// `suffixe` permet de distinguer une sauvegarde particulière (ex. « avant-import »).
pub fn sauvegarder(
    conn: &Connection,
    dossier: &Path,
    suffixe: Option<&str>,
) -> Result<PathBuf, String> {
    fs::create_dir_all(dossier).map_err(|e| format!("sauvegarde: {e}"))?;
    let stamp = horodatage_fichier(conn).map_err(|e| e.to_string())?;
    let nom = match suffixe {
        Some(s) => format!("anymus_{stamp}_{s}.db"),
        None => format!("anymus_{stamp}.db"),
    };
    let mut cible = dossier.join(&nom);
    // Deux sauvegardes dans la même seconde : on ajoute un numéro.
    let mut n = 2;
    while cible.exists() {
        cible = dossier.join(nom.replace(".db", &format!("_{n}.db")));
        n += 1;
    }
    let chemin = cible.to_string_lossy().to_string();
    conn.execute("VACUUM INTO ?1", params![chemin])
        .map_err(|e| format!("sauvegarde: {e}"))?;
    tourner_sauvegardes(dossier)?;
    Ok(cible)
}

/// Garde uniquement les `SAUVEGARDES_GARDEES` sauvegardes les plus récentes.
/// Les noms commencent par la date, donc l'ordre alphabétique est l'ordre chronologique.
pub fn tourner_sauvegardes(dossier: &Path) -> Result<(), String> {
    let mut fichiers: Vec<PathBuf> = fs::read_dir(dossier)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            let nom = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            nom.starts_with("anymus_") && nom.ends_with(".db")
        })
        .collect();
    fichiers.sort();
    while fichiers.len() > SAUVEGARDES_GARDEES {
        let plus_ancien = fichiers.remove(0);
        fs::remove_file(&plus_ancien).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Liste des sauvegardes existantes, de la plus récente à la plus ancienne.
pub fn lister_sauvegardes(dossier: &Path) -> Vec<String> {
    let mut noms: Vec<String> = fs::read_dir(dossier)
        .map(|it| {
            it.filter_map(|e| e.ok())
                .filter_map(|e| e.file_name().to_str().map(String::from))
                .filter(|n| n.starts_with("anymus_") && n.ends_with(".db"))
                .collect()
        })
        .unwrap_or_default();
    noms.sort();
    noms.reverse();
    noms
}

/// Applique les migrations manquantes, chacune dans une transaction.
pub fn migrer(conn: &mut Connection) -> Result<(), String> {
    let actuelle: i32 = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if actuelle > VERSION_SCHEMA {
        return Err(format!(
            "base_trop_recente: schéma {actuelle}, application {VERSION_SCHEMA}"
        ));
    }
    for (i, sql) in MIGRATIONS.iter().enumerate() {
        let version = i as i32 + 1;
        if version <= actuelle {
            continue;
        }
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute_batch(sql)
            .map_err(|e| format!("migration {version}: {e}"))?;
        tx.pragma_update(None, "user_version", version)
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Ouvre la base au démarrage :
/// 1. si elle existe déjà, en fait une sauvegarde datée (avant toute migration) ;
/// 2. applique les migrations ;
/// 3. injecte les données de démonstration si c'est le tout premier lancement ;
/// 4. crée les six habitudes de départ (une seule fois, V2).
/// Renvoie la connexion et le chemin de la sauvegarde créée, s'il y en a une.
pub fn ouvrir_au_demarrage(chemins: &Chemins) -> Result<(Connection, Option<PathBuf>), String> {
    if let Some(parent) = chemins.base.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let existait = chemins.base.exists();
    let mut conn = Connection::open(&chemins.base).map_err(|e| e.to_string())?;
    conn.pragma_update(None, "foreign_keys", "ON")
        .map_err(|e| e.to_string())?;
    let sauvegarde = if existait {
        Some(sauvegarder(&conn, &chemins.sauvegardes, None)?)
    } else {
        None
    };
    migrer(&mut conn)?;
    injecter_demo_si_premier_lancement(&conn)?;
    crate::habitudes::creer_initiales_si_absentes(&conn)?;
    Ok((conn, sauvegarde))
}

/// Lit un paramètre (None s'il n'existe pas).
pub fn lire_parametre(conn: &Connection, cle: &str) -> Option<String> {
    conn.query_row(
        "SELECT valeur FROM parametres WHERE cle = ?1",
        params![cle],
        |r| r.get(0),
    )
    .ok()
}

pub fn ecrire_parametre(conn: &Connection, cle: &str, valeur: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO parametres (cle, valeur) VALUES (?1, ?2)
         ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur",
        params![cle, valeur],
    )
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Données d'exemple réalistes, marquées `demo = 1`, injectées une seule fois.
/// Le paramètre `demo_injectee` empêche toute réinjection, même après effacement.
pub fn injecter_demo_si_premier_lancement(conn: &Connection) -> Result<(), String> {
    if lire_parametre(conn, "demo_injectee").is_some() {
        return Ok(());
    }
    // Dates relatives au jour local (UTC+1).
    let jour = |n: i32| format!("date('now','+1 hour','{n:+} days')");
    let taches: [(&str, &str, &str, Option<i32>, &str, &str); 6] = [
        ("Préparer le planning de la semaine", "Lister les rendez-vous et les échéances importantes.", "elevee", Some(0), "Organisation", "a_faire"),
        ("Réviser le chapitre 3", "Relire les notes et refaire les exercices.", "normale", Some(1), "Études", "a_faire"),
        ("Payer la facture d'électricité", "", "urgente", Some(-1), "Maison", "a_faire"),
        ("Avancer le projet Anymus", "Tester la V1 et noter les retours dans docs/retours.md.", "elevee", Some(3), "Projet", "en_cours"),
        ("Faire les courses", "Fruits, riz, savon.", "basse", None, "Maison", "a_faire"),
        ("Ranger le bureau", "", "normale", None, "Maison", "termine"),
    ];
    for (pos, (titre, desc, prio, ech, cat, statut)) in taches.iter().enumerate() {
        let echeance = match ech {
            Some(n) => jour(*n),
            None => "NULL".to_string(),
        };
        let termine = if *statut == "termine" { SQL_MAINTENANT } else { "NULL" };
        let sql = format!(
            "INSERT INTO taches (titre, description, priorite, echeance, categorie, statut, position,
                                 cree_le, modifie_le, termine_le, demo)
             VALUES (?1, ?2, ?3, {echeance}, ?4, ?5, ?6, {SQL_MAINTENANT}, {SQL_MAINTENANT}, {termine}, 1)"
        );
        conn.execute(&sql, params![titre, desc, prio, cat, statut, pos as i64])
            .map_err(|e| e.to_string())?;
    }
    let evenements: [(&str, &str, i32, Option<&str>, Option<&str>); 4] = [
        ("Séance de sport", "Course et étirements.", 0, Some("18:00"), Some("19:00")),
        ("Rendez-vous chez le médecin", "Apporter le carnet de santé.", 2, Some("09:30"), None),
        ("Appel avec la famille", "", 4, Some("20:00"), Some("20:30")),
        ("Journée sans écran", "Lecture et promenade.", 6, None, None),
    ];
    for (titre, desc, n, debut, fin) in evenements.iter() {
        let sql = format!(
            "INSERT INTO evenements (titre, description, date, heure_debut, heure_fin, cree_le, modifie_le, demo)
             VALUES (?1, ?2, {}, ?3, ?4, {SQL_MAINTENANT}, {SQL_MAINTENANT}, 1)",
            jour(*n)
        );
        conn.execute(&sql, params![titre, desc, debut, fin])
            .map_err(|e| e.to_string())?;
    }
    ecrire_parametre(
        conn,
        "objectif_long_terme",
        "Devenir développeur autonome et lancer mes propres applications d'ici deux ans.",
    )?;
    ecrire_parametre(conn, "objectif_long_terme_demo", "1")?;
    ecrire_parametre(conn, "demo_injectee", "1")?;
    Ok(())
}

#[cfg(test)]
pub mod tests_outils {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static COMPTEUR: AtomicUsize = AtomicUsize::new(0);

    /// Dossier temporaire unique pour un test.
    pub fn dossier_temp(nom: &str) -> PathBuf {
        let n = COMPTEUR.fetch_add(1, Ordering::SeqCst);
        let d = std::env::temp_dir().join(format!(
            "anymus-test-{}-{}-{}",
            std::process::id(),
            nom,
            n
        ));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }
}

#[cfg(test)]
mod tests {
    use super::tests_outils::dossier_temp;
    use super::*;

    fn compter(conn: &Connection, table: &str) -> i64 {
        conn.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0))
            .unwrap()
    }

    #[test]
    fn premier_lancement_cree_schema_et_demo_sans_sauvegarde() {
        let d = dossier_temp("premier");
        let chemins = Chemins::depuis_dossier(&d);
        let (conn, sauvegarde) = ouvrir_au_demarrage(&chemins).unwrap();
        assert!(sauvegarde.is_none());
        let v: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, VERSION_SCHEMA);
        assert_eq!(compter(&conn, "taches"), 6);
        assert_eq!(compter(&conn, "evenements"), 4);
    }

    #[test]
    fn redemarrage_conserve_donnees_et_ne_reinjecte_pas_la_demo() {
        let d = dossier_temp("redemarrage");
        let chemins = Chemins::depuis_dossier(&d);
        {
            let (conn, _) = ouvrir_au_demarrage(&chemins).unwrap();
            conn.execute("DELETE FROM taches WHERE demo = 1", []).unwrap();
            conn.execute(
                "INSERT INTO taches (titre, cree_le, modifie_le) VALUES ('Ma tâche', 'x', 'x')",
                [],
            )
            .unwrap();
        }
        for _ in 0..3 {
            let (conn, sauvegarde) = ouvrir_au_demarrage(&chemins).unwrap();
            assert!(sauvegarde.is_some());
            assert_eq!(compter(&conn, "taches"), 1);
            let titre: String = conn
                .query_row("SELECT titre FROM taches", [], |r| r.get(0))
                .unwrap();
            assert_eq!(titre, "Ma tâche");
        }
    }

    #[test]
    fn rotation_garde_sept_sauvegardes() {
        let d = dossier_temp("rotation");
        let chemins = Chemins::depuis_dossier(&d);
        drop(ouvrir_au_demarrage(&chemins).unwrap());
        for _ in 0..10 {
            drop(ouvrir_au_demarrage(&chemins).unwrap());
        }
        let liste = lister_sauvegardes(&chemins.sauvegardes);
        assert_eq!(liste.len(), SAUVEGARDES_GARDEES);
        // Une sauvegarde est une vraie base lisible contenant les données.
        let copie = Connection::open(chemins.sauvegardes.join(&liste[0])).unwrap();
        assert_eq!(compter(&copie, "taches"), 6);
    }

    /// Condition de passage de la V2 : une base V1 remplie survit à la migration.
    #[test]
    fn base_v1_intacte_apres_migration_v2() {
        let d = dossier_temp("v1-vers-v2");
        let chemins = Chemins::depuis_dossier(&d);
        // Fabrique une base « V1 » : uniquement la première migration, puis des données.
        {
            let mut conn = Connection::open(&chemins.base).unwrap();
            let tx = conn.transaction().unwrap();
            tx.execute_batch(MIGRATIONS[0]).unwrap();
            tx.pragma_update(None, "user_version", 1).unwrap();
            tx.commit().unwrap();
            injecter_demo_si_premier_lancement(&conn).unwrap();
            conn.execute_batch(
                "INSERT INTO taches (titre, description, priorite, echeance, categorie, statut, position, cree_le, modifie_le)
                 VALUES ('Ma tâche V1', 'détail', 'urgente', '2026-12-20', 'Perso', 'en_cours', 3, 'a', 'b');
                 INSERT INTO evenements (titre, date, heure_debut, cree_le, modifie_le) VALUES ('Mon RDV', '2026-12-18', '10:00', 'a', 'b');
                 INSERT INTO priorites_jour (date, rang, texte, faite) VALUES ('2026-12-16', 1, 'Prio', 1);
                 INSERT INTO parametres (cle, valeur) VALUES ('prenom', 'Clive'), ('accent', 'violet');",
            )
            .unwrap();
        }
        let avant = {
            let conn = Connection::open(&chemins.base).unwrap();
            let lire = |sql: &str| -> Vec<String> {
                let mut st = conn.prepare(sql).unwrap();
                st.query_map([], |r| r.get::<_, String>(0)).unwrap().map(|x| x.unwrap()).collect()
            };
            (
                lire("SELECT id || titre || description || priorite || IFNULL(echeance,'') || categorie || statut || position || cree_le || modifie_le || IFNULL(termine_le,'') || demo FROM taches ORDER BY id"),
                lire("SELECT id || titre || date || IFNULL(heure_debut,'') || IFNULL(heure_fin,'') || demo FROM evenements ORDER BY id"),
                lire("SELECT date || rang || texte || faite FROM priorites_jour"),
                lire("SELECT cle || '=' || valeur FROM parametres ORDER BY cle"),
            )
        };
        assert_eq!(avant.0.len(), 7);

        let (conn, sauvegarde) = ouvrir_au_demarrage(&chemins).unwrap();
        // La sauvegarde est faite AVANT la migration : elle est encore en version 1.
        let copie = Connection::open(sauvegarde.unwrap()).unwrap();
        let v: i32 = copie.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, 1);
        let v: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, VERSION_SCHEMA);

        let lire = |sql: &str| -> Vec<String> {
            let mut st = conn.prepare(sql).unwrap();
            st.query_map([], |r| r.get::<_, String>(0)).unwrap().map(|x| x.unwrap()).collect()
        };
        assert_eq!(avant.0, lire("SELECT id || titre || description || priorite || IFNULL(echeance,'') || categorie || statut || position || cree_le || modifie_le || IFNULL(termine_le,'') || demo FROM taches ORDER BY id"));
        assert_eq!(avant.1, lire("SELECT id || titre || date || IFNULL(heure_debut,'') || IFNULL(heure_fin,'') || demo FROM evenements ORDER BY id"));
        assert_eq!(avant.2, lire("SELECT date || rang || texte || faite FROM priorites_jour"));
        // Paramètres : identiques, plus le repère des habitudes de départ ;
        // l'accent « violet » (V1) devient « indigo » (V2.5).
        let mut attendus: Vec<String> = avant.3.iter().map(|p| p.replace("accent=violet", "accent=indigo")).collect();
        attendus.push("habitudes_initiales_creees=1".into());
        attendus.sort();
        assert_eq!(attendus, lire("SELECT cle || '=' || valeur FROM parametres ORDER BY cle"));
        // Les tâches existantes ne sont liées à aucun objectif ; les 6 habitudes sont là.
        assert_eq!(compter(&conn, "taches WHERE objectif_id IS NOT NULL"), 0);
        assert_eq!(compter(&conn, "habitudes"), 6);
        assert_eq!(compter(&conn, "validations_habitude"), 0);
        // Les données V1 passent par les fonctions habituelles sans erreur.
        assert_eq!(crate::modele::lister_taches(&conn).unwrap().len(), 7);
    }

    /// Étape 5 : sur une base V2 (schéma 3), les priorités du jour et des jours futurs deviennent
    /// des tâches ; les priorités passées restent dans la table ; rien d'autre ne change.
    #[test]
    fn migration_4_convertit_les_priorites_en_taches() {
        let d = dossier_temp("v3-vers-v4");
        let chemins = Chemins::depuis_dossier(&d);
        let jour = |conn: &Connection, n: i32| -> String {
            conn.query_row(&format!("SELECT date('now','+1 hour','{n:+} days')"), [], |r| r.get(0)).unwrap()
        };
        let (hier, aujourdhui, demain) = {
            let mut conn = Connection::open(&chemins.base).unwrap();
            for (i, sql) in MIGRATIONS[..3].iter().enumerate() {
                let tx = conn.transaction().unwrap();
                tx.execute_batch(sql).unwrap();
                tx.pragma_update(None, "user_version", i as i32 + 1).unwrap();
                tx.commit().unwrap();
            }
            injecter_demo_si_premier_lancement(&conn).unwrap();
            let (h, a, d) = (jour(&conn, -1), jour(&conn, 0), jour(&conn, 1));
            conn.execute_batch(&format!(
                "INSERT INTO taches (titre, statut, position, cree_le, modifie_le) VALUES ('Existante', 'a_faire', 7, 'a', 'b');
                 INSERT INTO priorites_jour (date, rang, texte, faite) VALUES
                    ('{h}', 1, 'Passée', 1), ('{h}', 2, 'Passée 2', 0),
                    ('{a}', 1, '  Rendre le TP  ', 1), ('{a}', 3, 'Réviser', 0),
                    ('{d}', 2, 'Appeler Maman', 0);"
            ))
            .unwrap();
            (h, a, d)
        };
        let (conn, sauvegarde) = ouvrir_au_demarrage(&chemins).unwrap();
        // Sauvegarde faite avant la migration (encore en schéma 3, priorités intactes).
        let copie = Connection::open(sauvegarde.unwrap()).unwrap();
        assert_eq!(copie.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0)).unwrap(), 3);
        assert_eq!(compter(&copie, "priorites_jour"), 5);

        // Priorités passées gardées, les autres converties puis retirées.
        let restantes: Vec<String> = {
            let mut st = conn.prepare("SELECT date || ':' || rang || ':' || texte FROM priorites_jour ORDER BY date, rang").unwrap();
            st.query_map([], |r| r.get(0)).unwrap().map(|x| x.unwrap()).collect()
        };
        assert_eq!(restantes, vec![format!("{hier}:1:Passée"), format!("{hier}:2:Passée 2")]);
        let converties: Vec<(String, String, String, i64, bool)> = {
            let mut st = conn
                .prepare("SELECT titre, statut, jour_planifie, rang_du_jour, termine_le IS NOT NULL FROM taches WHERE jour_planifie IS NOT NULL ORDER BY jour_planifie, rang_du_jour")
                .unwrap();
            st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))).unwrap().map(|x| x.unwrap()).collect()
        };
        assert_eq!(
            converties,
            vec![
                ("Rendre le TP".into(), "termine".into(), aujourdhui.clone(), 1, true),
                ("Réviser".into(), "a_faire".into(), aujourdhui.clone(), 3, false),
                ("Appeler Maman".into(), "a_faire".into(), demain.clone(), 2, false),
            ]
        );
        // Les tâches existantes (6 exemples + 1) sont toujours là, sans jour planifié.
        assert_eq!(compter(&conn, "taches"), 10);
        assert_eq!(compter(&conn, "taches WHERE titre = 'Existante' AND position = 7 AND jour_planifie IS NULL"), 1);
        assert_eq!(compter(&conn, "journees"), 0);
        // Un redémarrage ne reconvertit rien.
        drop(conn);
        let (conn, _) = ouvrir_au_demarrage(&chemins).unwrap();
        assert_eq!(compter(&conn, "taches"), 10);
        assert_eq!(crate::modele::lister_taches(&conn).unwrap().len(), 10);
    }

    /// Vérifie la migration sur une COPIE d'une vraie base (jamais l'originale).
    /// Lancer avec : ANYMUS_COPIE_BASE=chemin\copie.db cargo test copie_reelle -- --ignored --nocapture
    #[test]
    #[ignore]
    fn copie_reelle_migree_sans_perte() {
        let Ok(chemin) = std::env::var("ANYMUS_COPIE_BASE") else { return };
        let chemin = PathBuf::from(chemin);
        let compter_tout = |conn: &Connection| -> Vec<i64> {
            ["taches", "evenements", "priorites_jour", "parametres"].iter().map(|t| compter(conn, t)).collect()
        };
        let empreinte = |conn: &Connection| -> String {
            conn.query_row(
                "SELECT group_concat(id || titre || statut || position || IFNULL(echeance,'') || demo, '|') FROM (SELECT * FROM taches ORDER BY id)",
                [], |r| r.get::<_, Option<String>>(0)).unwrap().unwrap_or_default()
        };
        let (avant, empreinte_avant) = {
            let conn = Connection::open(&chemin).unwrap();
            (compter_tout(&conn), empreinte(&conn))
        };
        let chemins = Chemins { base: chemin.clone(), sauvegardes: chemin.with_extension("sauvegardes") };
        let (conn, _) = ouvrir_au_demarrage(&chemins).unwrap();
        let apres = compter_tout(&conn);
        println!("avant (tâches, événements, priorités, paramètres) = {avant:?}");
        println!("après                                              = {apres:?}");
        assert_eq!(avant[..3], apres[..3]);
        assert_eq!(empreinte_avant, empreinte(&conn));
        println!("habitudes : {}", compter(&conn, "habitudes"));
    }

    #[test]
    fn migration_idempotente() {
        let d = dossier_temp("migration");
        let mut conn = Connection::open(d.join("x.db")).unwrap();
        migrer(&mut conn).unwrap();
        migrer(&mut conn).unwrap();
        let v: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, VERSION_SCHEMA);
    }
}
