//! Bilan de la semaine et revue de la semaine (V2.5, étape 10).
//!
//! Tout se calcule ici, depuis la base locale, sans aucun service externe. Les observations sont
//! des faits qui citent leurs données ; les suggestions sont des conseils, renvoyés à part.
//! Aucun chiffre n'est inventé : sans données, un chiffre vaut 0 (ou « aucun » pour la régularité).

use crate::db::SQL_MAINTENANT;
use crate::focus::{jour_local, secondes};
use crate::habitudes::attendus;
use crate::jours::{depuis_num, jour_semaine, vers_num};
use crate::modele::date_valide;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

/// Jours d'usage en dessous desquels les observations ne sont pas calculées.
pub const JOURS_USAGE_MIN: i64 = 7;
/// Sessions de Focus terminées (sur 28 jours) en dessous desquelles on ne parle pas de créneau.
pub const SESSIONS_CRENEAU_MIN: usize = 5;
/// Nombre maximal d'observations affichées.
pub const OBSERVATIONS_MAX: usize = 3;

// ---------- Revue de la semaine ----------

/// Une revue : les trois choisis pour la semaine qui commence ce lundi.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Revue {
    pub lundi: String,
    pub faite_le: Option<String>,
    /// « t:12 » (tâche) ou « j:3 » (jalon), trois au plus.
    #[serde(default)]
    pub choix: Vec<String>,
}

/// Lit un choix « t:12 » ou « j:3 ».
pub fn lire_choix(c: &str) -> Result<(char, i64), String> {
    let (genre, id) = c.split_once(':').ok_or("choix_invalide")?;
    let genre = match genre {
        "t" => 't',
        "j" => 'j',
        _ => return Err("choix_invalide".into()),
    };
    let id: i64 = id.parse().map_err(|_| "choix_invalide")?;
    Ok((genre, id))
}

fn est_un_lundi(jour: &str) -> bool {
    vers_num(jour).is_some_and(|n| jour_semaine(n) == 0)
}

pub fn verifier_revue(r: &Revue) -> Result<(), String> {
    if !est_un_lundi(&r.lundi) {
        return Err("date_invalide".into());
    }
    if r.choix.len() > 3 {
        return Err("choix_invalide".into());
    }
    for c in &r.choix {
        lire_choix(c)?;
    }
    Ok(())
}

fn ligne_revue(r: &rusqlite::Row) -> rusqlite::Result<Revue> {
    let choix: String = r.get(2)?;
    Ok(Revue {
        lundi: r.get(0)?,
        faite_le: r.get(1)?,
        choix: choix.split(',').filter(|c| !c.is_empty()).map(String::from).collect(),
    })
}

pub fn lire_revue(conn: &Connection, lundi: &str) -> Result<Option<Revue>, String> {
    conn.query_row("SELECT lundi, faite_le, choix FROM revues_semaine WHERE lundi = ?1", params![lundi], ligne_revue)
        .optional()
        .map_err(|e| e.to_string())
}

pub fn toutes_les_revues(conn: &Connection) -> Result<Vec<Revue>, String> {
    let mut st = conn
        .prepare("SELECT lundi, faite_le, choix FROM revues_semaine ORDER BY lundi")
        .map_err(|e| e.to_string())?;
    st.query_map([], ligne_revue)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

/// Enregistre la revue : les trois de la semaine qui commence `lundi`. Chaque choix doit viser
/// une tâche ou un jalon qui existe ; les doublons sont retirés.
pub fn enregistrer_revue(conn: &Connection, lundi: &str, choix: &[String]) -> Result<Revue, String> {
    let mut uniques: Vec<String> = Vec::new();
    for c in choix {
        if !uniques.contains(c) {
            uniques.push(c.clone());
        }
    }
    let r = Revue { lundi: lundi.into(), faite_le: None, choix: uniques };
    verifier_revue(&r)?;
    for c in &r.choix {
        let (genre, id) = lire_choix(c)?;
        let sql = if genre == 't' {
            "SELECT COUNT(*) FROM taches WHERE id = ?1"
        } else {
            "SELECT COUNT(*) FROM objectifs WHERE id = ?1 AND type = 'jalon'"
        };
        let n: i64 = conn.query_row(sql, params![id], |x| x.get(0)).map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("introuvable".into());
        }
    }
    conn.execute(
        &format!(
            "INSERT INTO revues_semaine (lundi, faite_le, choix) VALUES (?1, {SQL_MAINTENANT}, ?2)
             ON CONFLICT(lundi) DO UPDATE SET faite_le = excluded.faite_le, choix = excluded.choix"
        ),
        params![r.lundi, r.choix.join(",")],
    )
    .map_err(|e| e.to_string())?;
    lire_revue(conn, lundi)?.ok_or_else(|| "introuvable".into())
}

// ---------- Bilan ----------

/// Les quatre chiffres d'une semaine.
#[derive(Serialize, Debug, Default, Clone, PartialEq)]
pub struct Chiffres {
    pub taches_terminees: i64,
    pub focus_min: i64,
    /// Régularité des rituels en % (None : aucun rituel à tenir cette semaine-là).
    pub regularite: Option<i64>,
    pub jalons_atteints: i64,
}

/// Une observation : un fait, avec les données qui le prouvent.
#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(tag = "regle", rename_all = "snake_case")]
pub enum Observation {
    /// « Réviser le chapitre 3 reportée 3 fois »
    Reportee { titre: String, fois: i64 },
    /// « Lecture tenue 2 jours sur 5 »
    Rituel { nom: String, faits: i64, attendus: i64 },
    /// « Ton meilleur créneau de focus : 9 h à 11 h (4 sessions sur 6) »
    Creneau { debut_h: i64, fin_h: i64, sessions: i64, total: i64 },
    /// « Semaine prochaine : partiels le 19 janvier »
    SemaineProchaine { titre: String, date: String },
}

/// Une suggestion : un conseil, jamais présenté comme un fait.
#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(tag = "regle", rename_all = "snake_case")]
pub enum Suggestion {
    /// Une tâche reportée plusieurs fois : la découper, ou retirer sa date.
    Decouper { titre: String },
}

#[derive(Serialize, Debug)]
pub struct Bilan {
    pub lundi: String,
    pub chiffres: Chiffres,
    pub precedente: Chiffres,
    /// Minutes de focus par jour, du lundi au dimanche.
    pub focus_par_jour: Vec<i64>,
    pub jours_usage: i64,
    pub donnees_suffisantes: bool,
    pub observations: Vec<Observation>,
    pub suggestions: Vec<Suggestion>,
}

/// Une session de Focus terminée : jour local, heure locale de début, minutes.
struct Session {
    jour: i64,
    heure: i64,
    minutes: i64,
}

fn sessions_terminees(conn: &Connection) -> Result<Vec<Session>, String> {
    let mut st = conn
        .prepare("SELECT debut, COALESCE(duree_reelle_min, 0) FROM sessions_focus WHERE fin IS NOT NULL")
        .map_err(|e| e.to_string())?;
    let lignes = st
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
        .map_err(|e| e.to_string())?;
    let mut res = Vec::new();
    for l in lignes {
        let (debut, minutes) = l.map_err(|e| e.to_string())?;
        let (Some(jour), Some(s)) = (jour_local(&debut).and_then(|j| vers_num(&j)), secondes(&debut)) else { continue };
        let heure = (s + 3600).rem_euclid(86_400) / 3600;
        res.push(Session { jour, heure, minutes });
    }
    Ok(res)
}

/// Rituels : (nom, jours par semaine, premier jour suivi, jours validés).
fn rituels(conn: &Connection) -> Result<Vec<(String, i64, i64, Vec<i64>)>, String> {
    let mut st = conn
        .prepare("SELECT id, nom, jours_par_semaine, depuis FROM habitudes ORDER BY position, id")
        .map_err(|e| e.to_string())?;
    let habitudes = st
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, String>(3)?)))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    let mut res = Vec::new();
    for (id, nom, jps, depuis) in habitudes {
        let mut st = conn
            .prepare("SELECT date FROM validations_habitude WHERE habitude_id = ?1")
            .map_err(|e| e.to_string())?;
        let dates = st
            .query_map(params![id], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .filter_map(|d| d.ok().and_then(|d| vers_num(&d)))
            .collect();
        res.push((nom, jps, vers_num(&depuis).unwrap_or(i64::MAX), dates));
    }
    Ok(res)
}

/// Pour chaque rituel, sur la semaine (jusqu'à `fin`) : (nom, faits, attendus).
/// Attendus : la fréquence du rituel ramenée aux jours écoulés depuis le lundi (ou depuis sa
/// création), comme dans la vue Cap.
fn tenue_des_rituels(conn: &Connection, lundi: i64, fin: i64) -> Result<Vec<(String, i64, i64)>, String> {
    let mut res = Vec::new();
    for (nom, jps, depuis, dates) in rituels(conn)? {
        let debut = lundi.max(depuis);
        if debut > fin {
            continue;
        }
        let attendu = attendus(jps, fin - debut + 1);
        let faits = dates.iter().filter(|d| **d >= debut && **d <= fin).count() as i64;
        res.push((nom, faits.min(attendu), attendu));
    }
    Ok(res)
}

fn compter(conn: &Connection, sql: &str, de: &str, a: &str) -> Result<i64, String> {
    conn.query_row(sql, params![de, a], |r| r.get(0)).map_err(|e| e.to_string())
}

/// Les quatre chiffres de la semaine qui commence `lundi`, arrêtée à `aujourdhui`.
fn chiffres(conn: &Connection, sessions: &[Session], lundi: i64, aujourdhui: i64) -> Result<Chiffres, String> {
    let fin = (lundi + 6).min(aujourdhui);
    if fin < lundi {
        return Ok(Chiffres::default());
    }
    let (de, a) = (depuis_num(lundi), depuis_num(fin));
    let taches_terminees = compter(
        conn,
        "SELECT COUNT(*) FROM taches WHERE statut = 'termine' AND termine_le IS NOT NULL
         AND date(termine_le, '+1 hour') BETWEEN ?1 AND ?2",
        &de,
        &a,
    )?;
    let jalons_atteints = compter(
        conn,
        "SELECT COUNT(*) FROM objectifs WHERE type = 'jalon' AND statut = 'atteint' AND atteint_le IS NOT NULL
         AND date(atteint_le, '+1 hour') BETWEEN ?1 AND ?2",
        &de,
        &a,
    )?;
    let focus_min = sessions.iter().filter(|s| s.jour >= lundi && s.jour <= fin).map(|s| s.minutes).sum();
    let tenue = tenue_des_rituels(conn, lundi, fin)?;
    let (faits, attendus): (i64, i64) = tenue.iter().fold((0, 0), |(f, t), (_, a, b)| (f + a, t + b));
    let regularite = (attendus > 0).then(|| ((faits * 100) as f64 / attendus as f64).round() as i64);
    Ok(Chiffres { taches_terminees, focus_min, regularite, jalons_atteints })
}

/// Premier jour d'usage : la plus ancienne trace laissée par l'utilisateur (hors exemples).
fn premier_jour(conn: &Connection) -> Result<Option<i64>, String> {
    let j: Option<String> = conn
        .query_row(
            "SELECT MIN(j) FROM (
                SELECT date(cree_le, '+1 hour') AS j FROM taches WHERE demo = 0
                UNION ALL SELECT date FROM validations_habitude
                UNION ALL SELECT date(debut, '+1 hour') FROM sessions_focus
                UNION ALL SELECT date FROM journees
             )",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    Ok(j.and_then(|j| vers_num(&j)))
}

/// Règle 1 : la tâche à faire la plus reportée (2 fois au moins).
fn regle_reportee(conn: &Connection) -> Result<Option<(String, i64)>, String> {
    conn.query_row(
        "SELECT titre, nb_reports FROM taches WHERE statut <> 'termine' AND nb_reports >= 2
         ORDER BY nb_reports DESC, id LIMIT 1",
        [],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .optional()
    .map_err(|e| e.to_string())
}

/// Règle 2 : le rituel le moins tenu de la semaine (au moins 2 jours attendus, pas tous faits).
fn regle_rituel(tenue: &[(String, i64, i64)]) -> Option<Observation> {
    tenue
        .iter()
        .filter(|(_, f, a)| *a >= 2 && f < a)
        .min_by(|x, y| (x.1 * y.2).cmp(&(y.1 * x.2)))
        .map(|(nom, f, a)| Observation::Rituel { nom: nom.clone(), faits: *f, attendus: *a })
}

/// Règle 3 : les deux heures où démarrent le plus de sessions, sur les 28 derniers jours
/// (5 sessions au moins, et ce créneau doit en réunir au moins 3). À égalité, le plus tôt.
fn regle_creneau(sessions: &[Session], fin: i64) -> Option<Observation> {
    let recentes: Vec<&Session> = sessions.iter().filter(|s| s.jour > fin - 28 && s.jour <= fin).collect();
    if recentes.len() < SESSIONS_CRENEAU_MIN {
        return None;
    }
    let (mut meilleur, mut n_meilleur) = (0, 0);
    for h in 0..24 {
        let n = recentes.iter().filter(|s| s.heure == h || s.heure == h + 1).count();
        if n > n_meilleur {
            (meilleur, n_meilleur) = (h, n);
        }
    }
    (n_meilleur >= 3).then(|| Observation::Creneau {
        debut_h: meilleur,
        fin_h: meilleur + 2,
        sessions: n_meilleur as i64,
        total: recentes.len() as i64,
    })
}

/// Règle 4 : ce qui arrive la semaine suivante (le premier événement, ou un jalon à échéance).
fn regle_semaine_prochaine(conn: &Connection, lundi_suivant: i64) -> Result<Option<Observation>, String> {
    let (de, a) = (depuis_num(lundi_suivant), depuis_num(lundi_suivant + 6));
    conn.query_row(
        "SELECT titre, d FROM (
            SELECT titre, date AS d, COALESCE(heure_debut, '') AS h FROM evenements WHERE date BETWEEN ?1 AND ?2
            UNION ALL
            SELECT titre, date_fin, '' FROM objectifs
             WHERE type = 'jalon' AND statut = 'en_cours' AND date_fin BETWEEN ?1 AND ?2
         ) ORDER BY d, h LIMIT 1",
        params![de, a],
        |r| Ok(Observation::SemaineProchaine { titre: r.get(0)?, date: r.get(1)? }),
    )
    .optional()
    .map_err(|e| e.to_string())
}

/// Le bilan de la semaine qui contient `jour`, vu depuis `aujourdhui`.
pub fn bilan(conn: &Connection, jour: &str, aujourdhui: &str) -> Result<Bilan, String> {
    if !date_valide(jour) || !date_valide(aujourdhui) {
        return Err("date_invalide".into());
    }
    let n = vers_num(jour).ok_or("date_invalide")?;
    let lundi = n - jour_semaine(n);
    let auj = vers_num(aujourdhui).ok_or("date_invalide")?;
    let sessions = sessions_terminees(conn)?;
    let fin = (lundi + 6).min(auj);

    let focus_par_jour = (0..7)
        .map(|i| sessions.iter().filter(|s| s.jour == lundi + i && s.jour <= auj).map(|s| s.minutes).sum())
        .collect();
    let jours_usage = premier_jour(conn)?.map_or(0, |p| (auj - p + 1).max(0));
    let donnees_suffisantes = jours_usage >= JOURS_USAGE_MIN;

    let mut observations = Vec::new();
    let mut suggestions = Vec::new();
    if donnees_suffisantes && fin >= lundi {
        if let Some((titre, fois)) = regle_reportee(conn)? {
            suggestions.push(Suggestion::Decouper { titre: titre.clone() });
            observations.push(Observation::Reportee { titre, fois });
        }
        if let Some(o) = regle_rituel(&tenue_des_rituels(conn, lundi, fin)?) {
            observations.push(o);
        }
        if let Some(o) = regle_creneau(&sessions, fin) {
            observations.push(o);
        }
    }
    // Ce qui arrive la semaine suivante est un fait d'agenda : il ne dépend pas de l'ancienneté.
    if let Some(o) = regle_semaine_prochaine(conn, lundi + 7)? {
        observations.push(o);
    }
    observations.truncate(OBSERVATIONS_MAX);

    Ok(Bilan {
        lundi: depuis_num(lundi),
        chiffres: chiffres(conn, &sessions, lundi, auj)?,
        precedente: chiffres(conn, &sessions, lundi - 7, auj)?,
        focus_par_jour,
        jours_usage,
        donnees_suffisantes,
        observations,
        suggestions,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};

    // Semaine du lundi 14 au dimanche 20 décembre 2026 ; « aujourd'hui » : jeudi 17.
    const LUNDI: &str = "2026-12-14";
    const AUJ: &str = "2026-12-17";

    /// Base vide (exemples et rituels de départ retirés), utilisée depuis le 1er décembre.
    fn base(nom: &str) -> Connection {
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&dossier_temp(nom))).unwrap();
        conn.execute_batch(
            "DELETE FROM taches; DELETE FROM habitudes; DELETE FROM evenements; DELETE FROM objectifs;
             DELETE FROM sessions_focus; DELETE FROM journees; DELETE FROM revues_semaine;
             INSERT INTO journees (date) VALUES ('2026-12-01');",
        )
        .unwrap();
        conn
    }

    fn tache(conn: &Connection, titre: &str, termine_le: Option<&str>, reports: i64) -> i64 {
        conn.execute(
            "INSERT INTO taches (titre, statut, cree_le, modifie_le, termine_le, nb_reports)
             VALUES (?1, ?2, '2026-12-01T08:00:00Z', '2026-12-01T08:00:00Z', ?3, ?4)",
            params![titre, if termine_le.is_some() { "termine" } else { "a_faire" }, termine_le, reports],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    /// Session terminée : début (UTC) et minutes.
    fn session(conn: &Connection, debut: &str, minutes: i64) {
        conn.execute(
            "INSERT INTO sessions_focus (debut, fin_prevue, fin, duree_prevue_min, duree_reelle_min, resultat)
             VALUES (?1, ?1, ?1, 25, ?2, 'terminee')",
            params![debut, minutes],
        )
        .unwrap();
    }

    fn rituel(conn: &Connection, nom: &str, jps: i64, depuis: &str, jours: &[&str]) {
        conn.execute(
            "INSERT INTO habitudes (nom, jours_par_semaine, depuis, cree_le, modifie_le) VALUES (?1, ?2, ?3, 'x', 'x')",
            params![nom, jps, depuis],
        )
        .unwrap();
        let id = conn.last_insert_rowid();
        for j in jours {
            conn.execute("INSERT INTO validations_habitude (habitude_id, date) VALUES (?1, ?2)", params![id, j]).unwrap();
        }
    }

    /// Jeu de données connu, vérifié à la main (voir docs/refonte-v2-5.md, étape 10).
    #[test]
    fn chiffres_verifies_a_la_main() {
        let c = base("bilan-chiffres");
        // Tâches terminées : 2 cette semaine (dont une le dimanche 13 à 23 h 30 UTC = lundi 14 à
        // 0 h 30 à Douala), 1 la semaine précédente, 1 non terminée.
        tache(&c, "A", Some("2026-12-13T23:30:00Z"), 0);
        tache(&c, "B", Some("2026-12-16T10:00:00Z"), 0);
        tache(&c, "C", Some("2026-12-09T10:00:00Z"), 0);
        tache(&c, "D", None, 0);
        // Focus : 25 min lundi, 50 min mercredi, 20 min la semaine précédente.
        session(&c, "2026-12-14T08:00:00Z", 25);
        session(&c, "2026-12-16T08:00:00Z", 50);
        session(&c, "2026-12-10T08:00:00Z", 20);
        // Rituels, du lundi 14 au jeudi 17 (4 jours) : Lecture tous les jours → 4 attendus, 3 faits ;
        // Sport 3 fois par semaine → round(3 × 4 / 7) = 2 attendus, 2 faits (le 3e ne compte pas).
        rituel(&c, "Lecture", 7, "2026-12-01", &["2026-12-14", "2026-12-15", "2026-12-17"]);
        rituel(&c, "Sport", 3, "2026-12-01", &["2026-12-14", "2026-12-15", "2026-12-16"]);
        // Jalon atteint le mardi 15 ; un autre la semaine précédente.
        c.execute_batch(
            "INSERT INTO objectifs (id, niveau, titre, type, statut, cree_le, modifie_le) VALUES (1, 'long_terme', 'Cap', 'cap', 'en_cours', 'x', 'x');
             INSERT INTO objectifs (parent_id, niveau, titre, type, statut, cree_le, modifie_le, atteint_le)
                VALUES (1, 'annuel', 'J1', 'jalon', 'atteint', 'x', 'x', '2026-12-15T12:00:00Z'),
                       (1, 'annuel', 'J0', 'jalon', 'atteint', 'x', 'x', '2026-12-08T12:00:00Z');",
        )
        .unwrap();

        let b = bilan(&c, "2026-12-16", AUJ).unwrap();
        assert_eq!(b.lundi, LUNDI);
        // Régularité : (3 + 2) / (4 + 2) = 83 %.
        assert_eq!(b.chiffres, Chiffres { taches_terminees: 2, focus_min: 75, regularite: Some(83), jalons_atteints: 1 });
        assert_eq!(b.focus_par_jour, vec![25, 0, 50, 0, 0, 0, 0]);
        // Semaine précédente (complète, 7 jours) : Lecture 7 attendus, Sport 3 attendus, 0 fait.
        assert_eq!(b.precedente, Chiffres { taches_terminees: 1, focus_min: 20, regularite: Some(0), jalons_atteints: 1 });
        assert_eq!(b.jours_usage, 17);
        assert!(b.donnees_suffisantes);
        // Une semaine future n'a rien.
        let futur = bilan(&c, "2026-12-28", AUJ).unwrap();
        assert_eq!(futur.chiffres, Chiffres::default());
    }

    #[test]
    fn donnees_insuffisantes_avant_sept_jours() {
        let c = base("bilan-insuffisant");
        c.execute("DELETE FROM journees", []).unwrap();
        c.execute("INSERT INTO journees (date) VALUES ('2026-12-12')", []).unwrap();
        tache(&c, "Réviser", None, 4);
        c.execute("UPDATE taches SET cree_le = '2026-12-12T08:00:00Z'", []).unwrap();
        let b = bilan(&c, AUJ, AUJ).unwrap();
        assert_eq!(b.jours_usage, 6);
        assert!(!b.donnees_suffisantes);
        assert!(b.observations.is_empty() && b.suggestions.is_empty());
        // Une base sans aucune trace : 0 jour.
        let vide = base("bilan-vide");
        vide.execute("DELETE FROM journees", []).unwrap();
        assert_eq!(bilan(&vide, AUJ, AUJ).unwrap().jours_usage, 0);
    }

    #[test]
    fn regle_tache_reportee_avec_sa_suggestion() {
        let c = base("bilan-reportee");
        tache(&c, "Une fois", None, 1);
        tache(&c, "Réviser le chapitre 3", None, 3);
        tache(&c, "Finie", Some("2026-12-15T10:00:00Z"), 5);
        let b = bilan(&c, AUJ, AUJ).unwrap();
        assert_eq!(b.observations, vec![Observation::Reportee { titre: "Réviser le chapitre 3".into(), fois: 3 }]);
        assert_eq!(b.suggestions, vec![Suggestion::Decouper { titre: "Réviser le chapitre 3".into() }]);
        // Une seule fois : rien.
        let c2 = base("bilan-reportee-2");
        tache(&c2, "Une fois", None, 1);
        assert!(bilan(&c2, AUJ, AUJ).unwrap().observations.is_empty());
    }

    #[test]
    fn regle_rituel_le_moins_tenu() {
        let c = base("bilan-rituel");
        rituel(&c, "Lecture", 7, "2026-12-01", &["2026-12-14", "2026-12-16"]); // 2 sur 4
        rituel(&c, "Sport", 3, "2026-12-01", &["2026-12-15"]); // 1 sur 2
        rituel(&c, "Code", 7, "2026-12-01", &["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"]); // tenu
        let b = bilan(&c, AUJ, AUJ).unwrap();
        // 2/4 et 1/2 sont à égalité : le premier rencontré (Lecture) est gardé.
        assert_eq!(b.observations, vec![Observation::Rituel { nom: "Lecture".into(), faits: 2, attendus: 4 }]);
        // Un rituel créé mercredi n'attend qu'à partir de mercredi.
        let c2 = base("bilan-rituel-2");
        rituel(&c2, "Nouveau", 7, "2026-12-16", &["2026-12-16"]); // 1 sur 2
        assert_eq!(
            bilan(&c2, AUJ, AUJ).unwrap().observations,
            vec![Observation::Rituel { nom: "Nouveau".into(), faits: 1, attendus: 2 }]
        );
    }

    #[test]
    fn regle_meilleur_creneau() {
        let c = base("bilan-creneau");
        // 4 sessions entre 9 h et 11 h (8 h et 9 h UTC), 2 l'après-midi : 6 sur 28 jours.
        for (d, h) in [("2026-12-10", "08"), ("2026-12-11", "09"), ("2026-12-14", "08"), ("2026-12-16", "09"),
                       ("2026-12-15", "14"), ("2026-12-17", "13")] {
            session(&c, &format!("{d}T{h}:15:00Z"), 25);
        }
        let b = bilan(&c, AUJ, AUJ).unwrap();
        assert_eq!(b.observations, vec![Observation::Creneau { debut_h: 9, fin_h: 11, sessions: 4, total: 6 }]);
        // Moins de 5 sessions : rien.
        let c2 = base("bilan-creneau-2");
        for d in ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"] {
            session(&c2, &format!("{d}T08:15:00Z"), 25);
        }
        assert!(bilan(&c2, AUJ, AUJ).unwrap().observations.is_empty());
    }

    #[test]
    fn regle_semaine_prochaine_et_limite_de_trois() {
        let c = base("bilan-prochaine");
        c.execute(
            "INSERT INTO evenements (titre, date, heure_debut, cree_le, modifie_le) VALUES
                ('Partiels', '2026-12-23', '08:00', 'x', 'x'), ('Plus tard', '2026-12-30', NULL, 'x', 'x')",
            [],
        )
        .unwrap();
        let b = bilan(&c, AUJ, AUJ).unwrap();
        assert_eq!(b.observations, vec![Observation::SemaineProchaine { titre: "Partiels".into(), date: "2026-12-23".into() }]);
        // Même avec peu de jours d'usage, l'agenda de la semaine prochaine reste un fait.
        c.execute("DELETE FROM journees", []).unwrap();
        assert_eq!(bilan(&c, AUJ, AUJ).unwrap().observations.len(), 1);
        // Quatre règles remplies : trois observations au plus.
        c.execute("INSERT INTO journees (date) VALUES ('2026-12-01')", []).unwrap();
        tache(&c, "Réviser", None, 2);
        rituel(&c, "Lecture", 7, "2026-12-01", &[]);
        for d in ["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"] {
            session(&c, &format!("{d}T08:15:00Z"), 25);
        }
        let b = bilan(&c, AUJ, AUJ).unwrap();
        assert_eq!(b.observations.len(), OBSERVATIONS_MAX);
        assert!(matches!(b.observations[0], Observation::Reportee { .. }));
    }

    #[test]
    fn revue_enregistree_et_relue() {
        let c = base("bilan-revue");
        let t = tache(&c, "Rendre le TP", None, 0);
        c.execute_batch(
            "INSERT INTO objectifs (id, niveau, titre, type, statut, cree_le, modifie_le) VALUES (1, 'long_terme', 'Cap', 'cap', 'en_cours', 'x', 'x');
             INSERT INTO objectifs (id, parent_id, niveau, titre, type, statut, cree_le, modifie_le) VALUES (2, 1, 'annuel', 'J', 'jalon', 'en_cours', 'x', 'x');",
        )
        .unwrap();
        let choix = vec![format!("t:{t}"), "j:2".into(), format!("t:{t}")];
        let r = enregistrer_revue(&c, "2026-12-21", &choix).unwrap();
        assert_eq!(r.choix, vec![format!("t:{t}"), "j:2".to_string()]);
        assert!(r.faite_le.is_some());
        assert_eq!(lire_revue(&c, "2026-12-21").unwrap(), Some(r));
        // Refus : pas un lundi, un cap au lieu d'un jalon, une tâche inconnue, plus de trois choix.
        assert!(enregistrer_revue(&c, "2026-12-22", &[]).is_err());
        assert!(enregistrer_revue(&c, "2026-12-21", &["j:1".into()]).is_err());
        assert!(enregistrer_revue(&c, "2026-12-21", &["t:999".into()]).is_err());
        assert!(enregistrer_revue(&c, "2026-12-21", &["t:1".into(), "t:2".into(), "t:3".into(), "t:4".into()]).is_err());
        assert!(lire_choix("x:3").is_err() && lire_choix("t:").is_err());
    }

    #[test]
    fn reports_comptes_et_sauvegarde_aller_retour() {
        use crate::modele::planifier_tache;
        let mut c = base("bilan-reports");
        let t = tache(&c, "Réviser", None, 0);
        planifier_tache(&c, t, Some("2026-12-14".into()), None).unwrap(); // premier jour : pas un report
        planifier_tache(&c, t, Some("2026-12-16".into()), None).unwrap(); // repoussée : 1
        planifier_tache(&c, t, Some("2026-12-15".into()), None).unwrap(); // avancée : pas un report
        planifier_tache(&c, t, None, None).unwrap(); // sans date : pas un report
        planifier_tache(&c, t, Some("2026-12-18".into()), None).unwrap();
        let x = planifier_tache(&c, t, Some("2026-12-21".into()), None).unwrap(); // repoussée : 2
        assert_eq!(x.nb_reports, 2);
        // Jalon atteint : date d'atteinte posée, retirée s'il repasse en cours.
        use crate::objectifs::{creer_objectif, modifier_objectif, tests::saisie};
        let cap = creer_objectif(&c, &saisie("Cap", None)).unwrap();
        let mut sj = saisie("Jalon", Some(cap.id));
        sj.type_ = "jalon".into();
        let j = creer_objectif(&c, &sj).unwrap();
        assert!(j.atteint_le.is_none());
        sj.statut = "atteint".into();
        assert!(modifier_objectif(&c, j.id, &sj).unwrap().atteint_le.is_some());
        enregistrer_revue(&c, "2026-12-21", &[format!("t:{t}"), format!("j:{}", j.id)]).unwrap();
        // Export puis import : reports, date d'atteinte et revue reviennent à l'identique.
        let avant = crate::export::exporter(&c).unwrap();
        crate::export::importer(&mut c, &avant).unwrap();
        let apres = crate::export::exporter(&c).unwrap();
        assert_eq!(apres.donnees.revues_semaine, avant.donnees.revues_semaine);
        assert_eq!(crate::modele::lire_tache(&c, t).unwrap().nb_reports, 2);
        assert_eq!(apres.donnees.objectifs, avant.donnees.objectifs);
    }
}
