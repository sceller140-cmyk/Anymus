//! Focus (V2.5, étape 9 ; remplace la V3) : des sessions de concentration, reliées ou non à une tâche.
//!
//! Le temps se calcule toujours à partir des horodatages (début, pauses, fin), jamais avec un compteur
//! qui avance chaque seconde : il reste juste si l'app est réduite, si le PC se met en veille ou si
//! l'app redémarre. Une session sans fin enregistrée est « en cours » et reprend au redémarrage.
//! Les horodatages sont en UTC, au format AAAA-MM-JJTHH:MM:SSZ.

use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const DUREE_MAX_MIN: i64 = 240;
pub const PAUSE_MAX_MIN: i64 = 60;
const LONGUEUR_NOTE_MAX: usize = 200;
/// Afrique/Douala : UTC+1, sans heure d'été (pour savoir à quel jour appartient une session).
const DECALAGE_LOCAL_S: i64 = 3600;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct SessionFocus {
    pub id: i64,
    pub tache_id: Option<i64>,
    pub debut: String,
    pub fin_prevue: String,
    pub fin: Option<String>,
    pub duree_prevue_min: i64,
    #[serde(default)]
    pub pause_prevue_min: i64,
    pub duree_reelle_min: Option<i64>,
    #[serde(default)]
    pub temps_pause_s: i64,
    #[serde(default)]
    pub en_pause_depuis: Option<String>,
    #[serde(default)]
    pub interruptions: i64,
    #[serde(default)]
    pub note: String,
    pub resultat: Option<String>,
}

// ----- Horodatages (sans dépendance) -----

/// Secondes depuis 1970 (UTC).
pub fn maintenant() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn jours_depuis_civil(a: i64, m: i64, j: i64) -> i64 {
    let a = if m <= 2 { a - 1 } else { a };
    let ere = a.div_euclid(400);
    let ae = a - ere * 400;
    let mp = (m + 9) % 12;
    let jda = (153 * mp + 2) / 5 + j - 1;
    let jde = ae * 365 + ae / 4 - ae / 100 + jda;
    ere * 146_097 + jde - 719_468
}

fn civil_depuis_jours(z: i64) -> (i64, i64, i64) {
    let z = z + 719_468;
    let ere = z.div_euclid(146_097);
    let jde = z - ere * 146_097;
    let ae = (jde - jde / 1460 + jde / 36_524 - jde / 146_096) / 365;
    let jda = jde - (365 * ae + ae / 4 - ae / 100);
    let mp = (5 * jda + 2) / 153;
    let j = jda - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { ae + ere * 400 + 1 } else { ae + ere * 400 }, m, j)
}

pub fn iso(s: i64) -> String {
    let (a, m, j) = civil_depuis_jours(s.div_euclid(86_400));
    let r = s.rem_euclid(86_400);
    format!("{a:04}-{m:02}-{j:02}T{:02}:{:02}:{:02}Z", r / 3600, r % 3600 / 60, r % 60)
}

pub fn secondes(iso: &str) -> Option<i64> {
    let b = iso.as_bytes();
    if b.len() != 20 || b[4] != b'-' || b[7] != b'-' || b[10] != b'T' || b[13] != b':' || b[16] != b':' || b[19] != b'Z' {
        return None;
    }
    let n = |a: usize, z: usize| iso.get(a..z)?.parse::<i64>().ok();
    let (a, m, j, h, mi, s) = (n(0, 4)?, n(5, 7)?, n(8, 10)?, n(11, 13)?, n(14, 16)?, n(17, 19)?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&j) || h > 23 || mi > 59 || s > 59 {
        return None;
    }
    Some(jours_depuis_civil(a, m, j) * 86_400 + h * 3600 + mi * 60 + s)
}

/// Jour local (Afrique/Douala) d'un horodatage.
pub fn jour_local(iso_utc: &str) -> Option<String> {
    let (a, m, j) = civil_depuis_jours((secondes(iso_utc)? + DECALAGE_LOCAL_S).div_euclid(86_400));
    Some(format!("{a:04}-{m:02}-{j:02}"))
}

// ----- Calcul du temps -----

/// Secondes de concentration effective à l'instant `t` : temps écoulé depuis le début, moins les
/// pauses terminées et la pause en cours. Après la fin, le temps s'arrête à la fin.
pub fn secondes_effectives(s: &SessionFocus, t: i64) -> i64 {
    let Some(debut) = secondes(&s.debut) else { return 0 };
    let t = s.fin.as_deref().and_then(secondes).map_or(t, |f| f.min(t));
    let pause_en_cours = s.en_pause_depuis.as_deref().and_then(secondes).map_or(0, |p| (t - p).max(0));
    (t - debut - s.temps_pause_s - pause_en_cours).max(0)
}

/// Secondes restantes avant la fin prévue (0 si le temps est écoulé). Même calcul que
/// `secondesRestantes` dans src/lib/focus.ts, qui compte entre deux appels.
#[cfg_attr(not(test), allow(dead_code))]
pub fn secondes_restantes(s: &SessionFocus, t: i64) -> i64 {
    (s.duree_prevue_min * 60 - secondes_effectives(s, t)).max(0)
}

fn fin_prevue(debut: i64, duree_min: i64, pause_s: i64) -> String {
    iso(debut + duree_min * 60 + pause_s)
}

// ----- Base -----

const COLONNES: &str = "id, tache_id, debut, fin_prevue, fin, duree_prevue_min, pause_prevue_min, duree_reelle_min,
                        temps_pause_s, en_pause_depuis, interruptions, note, resultat";

fn depuis_ligne(r: &rusqlite::Row) -> rusqlite::Result<SessionFocus> {
    Ok(SessionFocus {
        id: r.get(0)?,
        tache_id: r.get(1)?,
        debut: r.get(2)?,
        fin_prevue: r.get(3)?,
        fin: r.get(4)?,
        duree_prevue_min: r.get(5)?,
        pause_prevue_min: r.get(6)?,
        duree_reelle_min: r.get(7)?,
        temps_pause_s: r.get(8)?,
        en_pause_depuis: r.get(9)?,
        interruptions: r.get(10)?,
        note: r.get(11)?,
        resultat: r.get(12)?,
    })
}

fn lire(conn: &Connection, id: i64) -> Result<SessionFocus, String> {
    conn.query_row(&format!("SELECT {COLONNES} FROM sessions_focus WHERE id = ?1"), params![id], depuis_ligne)
        .optional()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "introuvable".into())
}

pub fn toutes_les_sessions(conn: &Connection) -> Result<Vec<SessionFocus>, String> {
    let mut st = conn
        .prepare(&format!("SELECT {COLONNES} FROM sessions_focus ORDER BY id"))
        .map_err(|e| e.to_string())?;
    let l = st
        .query_map([], depuis_ligne)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(l)
}

/// La session sans fin enregistrée, s'il y en a une (elle reprend au redémarrage).
pub fn session_en_cours(conn: &Connection) -> Result<Option<SessionFocus>, String> {
    conn.query_row(
        &format!("SELECT {COLONNES} FROM sessions_focus WHERE fin IS NULL ORDER BY id DESC LIMIT 1"),
        [],
        depuis_ligne,
    )
    .optional()
    .map_err(|e| e.to_string())
}

pub fn verifier_session(s: &SessionFocus) -> Result<(), String> {
    if !(1..=DUREE_MAX_MIN).contains(&s.duree_prevue_min) || !(0..=PAUSE_MAX_MIN).contains(&s.pause_prevue_min) {
        return Err("duree_focus_invalide".into());
    }
    let ok = |x: &str| secondes(x).is_some();
    if !ok(&s.debut) || !ok(&s.fin_prevue) || s.fin.as_deref().is_some_and(|f| !ok(f)) || s.en_pause_depuis.as_deref().is_some_and(|p| !ok(p)) {
        return Err("date_invalide".into());
    }
    if s.temps_pause_s < 0 || s.interruptions < 0 || s.duree_reelle_min.is_some_and(|d| d < 0) {
        return Err("valeur_invalide".into());
    }
    if s.resultat.as_deref().is_some_and(|r| r != "terminee" && r != "arretee") || s.fin.is_some() != s.resultat.is_some() {
        return Err("valeur_invalide".into());
    }
    if s.note.chars().count() > LONGUEUR_NOTE_MAX * 20 {
        return Err("texte_trop_long".into());
    }
    Ok(())
}

pub fn demarrer(conn: &Connection, tache_id: Option<i64>, duree_min: i64, pause_min: i64, t: i64) -> Result<SessionFocus, String> {
    if !(1..=DUREE_MAX_MIN).contains(&duree_min) || !(0..=PAUSE_MAX_MIN).contains(&pause_min) {
        return Err("duree_focus_invalide".into());
    }
    if session_en_cours(conn)?.is_some() {
        return Err("focus_deja_en_cours".into());
    }
    if let Some(id) = tache_id {
        let existe: bool = conn
            .query_row("SELECT EXISTS(SELECT 1 FROM taches WHERE id = ?1)", params![id], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        if !existe {
            return Err("introuvable".into());
        }
    }
    conn.execute(
        "INSERT INTO sessions_focus (tache_id, debut, fin_prevue, duree_prevue_min, pause_prevue_min)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![tache_id, iso(t), fin_prevue(t, duree_min, 0), duree_min, pause_min],
    )
    .map_err(|e| e.to_string())?;
    lire(conn, conn.last_insert_rowid())
}

fn en_cours(conn: &Connection, id: i64) -> Result<SessionFocus, String> {
    let s = lire(conn, id)?;
    if s.fin.is_some() {
        return Err("focus_termine".into());
    }
    Ok(s)
}

pub fn mettre_en_pause(conn: &Connection, id: i64, t: i64) -> Result<SessionFocus, String> {
    let s = en_cours(conn, id)?;
    if s.en_pause_depuis.is_none() {
        conn.execute("UPDATE sessions_focus SET en_pause_depuis = ?2 WHERE id = ?1", params![id, iso(t)])
            .map_err(|e| e.to_string())?;
    }
    lire(conn, id)
}

pub fn reprendre(conn: &Connection, id: i64, t: i64) -> Result<SessionFocus, String> {
    let s = en_cours(conn, id)?;
    if let Some(p) = s.en_pause_depuis.as_deref().and_then(secondes) {
        let pause = s.temps_pause_s + (t - p).max(0);
        let debut = secondes(&s.debut).unwrap_or(t);
        conn.execute(
            "UPDATE sessions_focus SET en_pause_depuis = NULL, temps_pause_s = ?2, fin_prevue = ?3 WHERE id = ?1",
            params![id, pause, fin_prevue(debut, s.duree_prevue_min, pause)],
        )
        .map_err(|e| e.to_string())?;
    }
    lire(conn, id)
}

/// Ajoute une interruption, avec une note facultative d'une ligne (gardée avec son heure locale).
pub fn interruption(conn: &Connection, id: i64, note: &str, t: i64) -> Result<SessionFocus, String> {
    let s = en_cours(conn, id)?;
    let note = note.trim().replace(['\n', '\r'], " ");
    if note.chars().count() > LONGUEUR_NOTE_MAX {
        return Err("texte_trop_long".into());
    }
    let mut notes = s.note.clone();
    if !note.is_empty() {
        let heure = &iso(t + DECALAGE_LOCAL_S)[11..16];
        if !notes.is_empty() {
            notes.push('\n');
        }
        notes.push_str(&format!("{heure} {note}"));
    }
    conn.execute(
        "UPDATE sessions_focus SET interruptions = interruptions + 1, note = ?2 WHERE id = ?1",
        params![id, notes],
    )
    .map_err(|e| e.to_string())?;
    lire(conn, id)
}

/// Termine la session (« terminee » : temps écoulé ; « arretee » : arrêtée avant la fin).
/// La durée réelle est la concentration effective, plafonnée à la durée prévue.
pub fn terminer(conn: &Connection, id: i64, resultat: &str, t: i64) -> Result<SessionFocus, String> {
    if resultat != "terminee" && resultat != "arretee" {
        return Err("valeur_invalide".into());
    }
    let mut s = en_cours(conn, id)?;
    // Fermer une pause en cours : elle compte comme pause, pas comme concentration.
    if let Some(p) = s.en_pause_depuis.as_deref().and_then(secondes) {
        s.temps_pause_s += (t - p).max(0);
        s.en_pause_depuis = None;
    }
    let effectif = secondes_effectives(&s, t).min(s.duree_prevue_min * 60);
    let reelle = (effectif + 30) / 60;
    // Fin réelle : jamais après la fin prévue (le temps passé sur l'écran de fin ne compte pas).
    let debut = secondes(&s.debut).unwrap_or(t);
    let fin = t.min(debut + s.duree_prevue_min * 60 + s.temps_pause_s);
    conn.execute(
        "UPDATE sessions_focus SET fin = ?2, duree_reelle_min = ?3, resultat = ?4, temps_pause_s = ?5, en_pause_depuis = NULL
         WHERE id = ?1",
        params![id, iso(fin), reelle, resultat, s.temps_pause_s],
    )
    .map_err(|e| e.to_string())?;
    lire(conn, id)
}

#[derive(Serialize, Debug, Default, PartialEq)]
pub struct TotauxFocus {
    /// Minutes de focus par tâche (sessions terminées ou arrêtées).
    pub par_tache: BTreeMap<i64, i64>,
    /// Minutes par cap (tâches reliées au cap ou à l'un de ses jalons).
    pub par_cap: BTreeMap<i64, i64>,
    /// Minutes du jour demandé (heure d'Afrique/Douala).
    pub jour_min: i64,
}

pub fn totaux(conn: &Connection, jour: &str) -> Result<TotauxFocus, String> {
    let mut res = TotauxFocus::default();
    let mut st = conn
        .prepare(
            "SELECT s.tache_id, s.debut, s.duree_reelle_min,
                    CASE WHEN o.type = 'jalon' THEN o.parent_id ELSE o.id END
             FROM sessions_focus s
             LEFT JOIN taches t ON t.id = s.tache_id
             LEFT JOIN objectifs o ON o.id = t.objectif_id
             WHERE s.fin IS NOT NULL",
        )
        .map_err(|e| e.to_string())?;
    let lignes = st
        .query_map([], |r| Ok((r.get::<_, Option<i64>>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<i64>>(2)?, r.get::<_, Option<i64>>(3)?)))
        .map_err(|e| e.to_string())?;
    for l in lignes {
        let (tache, debut, min, cap) = l.map_err(|e| e.to_string())?;
        let min = min.unwrap_or(0);
        if let Some(t) = tache {
            *res.par_tache.entry(t).or_default() += min;
        }
        if let Some(c) = cap {
            *res.par_cap.entry(c).or_default() += min;
        }
        if jour_local(&debut).as_deref() == Some(jour) {
            res.jour_min += min;
        }
    }
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};
    use crate::modele::{creer_tache, tests::saisie as saisie_tache};

    const T0: i64 = 1_798_102_800; // 2026-12-24T09:00:00Z (10 h à Douala)

    #[test]
    fn horodatages_aller_retour() {
        assert_eq!(iso(T0), "2026-12-24T09:00:00Z");
        assert_eq!(secondes("2026-12-24T09:00:00Z"), Some(T0));
        assert_eq!(secondes(&iso(951_782_400)), Some(951_782_400)); // 29 février 2000
        assert_eq!(iso(951_782_400), "2000-02-29T00:00:00Z");
        assert_eq!(secondes("2026-13-01T00:00:00Z"), None);
        assert_eq!(secondes("2026-12-24 09:00:00"), None);
        // 23 h 30 UTC = 0 h 30 le lendemain à Douala.
        assert_eq!(jour_local("2026-12-24T23:30:00Z").as_deref(), Some("2026-12-25"));
        assert_eq!(jour_local("2026-12-24T22:59:59Z").as_deref(), Some("2026-12-24"));
    }

    #[test]
    fn duree_juste_avec_pauses_et_redemarrage() {
        let d = dossier_temp("focus-pauses");
        let chemins = Chemins::depuis_dossier(&d);
        let id = {
            let (conn, _) = ouvrir_au_demarrage(&chemins).unwrap();
            let s = demarrer(&conn, None, 25, 5, T0).unwrap();
            assert_eq!(s.fin_prevue, iso(T0 + 25 * 60));
            assert_eq!(secondes_restantes(&s, T0 + 600), 15 * 60);
            // Pause à 10 min, pendant 4 min.
            let s = mettre_en_pause(&conn, s.id, T0 + 600).unwrap();
            assert_eq!(secondes_effectives(&s, T0 + 840), 600, "le temps ne court pas pendant la pause");
            let s = reprendre(&conn, s.id, T0 + 840).unwrap();
            assert_eq!(s.temps_pause_s, 240);
            assert_eq!(s.fin_prevue, iso(T0 + 29 * 60), "la fin prévue recule de la durée de la pause");
            assert_eq!(demarrer(&conn, None, 25, 5, T0 + 900).unwrap_err(), "focus_deja_en_cours");
            // Nouvelle pause, puis l'app se ferme pendant la pause.
            mettre_en_pause(&conn, s.id, T0 + 1200).unwrap();
            s.id
        };
        // Réouverture 10 minutes plus tard : la session reprend, toujours en pause, avec le bon temps.
        let (conn, _) = ouvrir_au_demarrage(&chemins).unwrap();
        let s = session_en_cours(&conn).unwrap().expect("la session reprend au redémarrage");
        assert_eq!(s.id, id);
        assert_eq!(secondes_effectives(&s, T0 + 1800), 960, "16 min de concentration (10 + 6)");
        let s = reprendre(&conn, id, T0 + 1800).unwrap();
        assert_eq!(s.temps_pause_s, 240 + 600);
        assert_eq!(secondes_restantes(&s, T0 + 1800), 9 * 60);
        // Le temps est écoulé à T0 + 1800 + 540 ; l'utilisateur ne revient que bien plus tard.
        assert_eq!(secondes_restantes(&s, T0 + 9000), 0);
        let s = terminer(&conn, id, "terminee", T0 + 9000).unwrap();
        assert_eq!(s.duree_reelle_min, Some(25), "plafonnée à la durée prévue");
        assert_eq!(s.fin.as_deref(), Some(iso(T0 + 2340).as_str()), "la fin est la fin prévue, pas le retour");
        assert!(session_en_cours(&conn).unwrap().is_none());
        assert_eq!(reprendre(&conn, id, T0 + 9100).unwrap_err(), "focus_termine");
    }

    #[test]
    fn arret_interruptions_et_totaux() {
        let d = dossier_temp("focus-totaux");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let tache = creer_tache(&conn, &saisie_tache("Rendre le TP", "a_faire")).unwrap();
        assert_eq!(demarrer(&conn, Some(9999), 25, 5, T0).unwrap_err(), "introuvable");
        assert_eq!(demarrer(&conn, None, 0, 5, T0).unwrap_err(), "duree_focus_invalide");
        let s = demarrer(&conn, Some(tache.id), 50, 10, T0).unwrap();
        let s = interruption(&conn, s.id, "  Appel de Paul ", T0 + 300).unwrap();
        let s = interruption(&conn, s.id, "", T0 + 400).unwrap();
        assert_eq!(s.interruptions, 2);
        assert_eq!(s.note, "10:05 Appel de Paul");
        // Arrêtée en pause après 20 min de concentration.
        mettre_en_pause(&conn, s.id, T0 + 1200).unwrap();
        let s = terminer(&conn, s.id, "arretee", T0 + 1500).unwrap();
        assert_eq!((s.duree_reelle_min, s.temps_pause_s, s.resultat.as_deref()), (Some(20), 300, Some("arretee")));
        // Une session sans tâche fonctionne et compte pour le jour.
        let libre = demarrer(&conn, None, 25, 5, T0 + 3600).unwrap();
        terminer(&conn, libre.id, "terminee", T0 + 3600 + 25 * 60).unwrap();
        let tot = totaux(&conn, "2026-12-24").unwrap();
        assert_eq!(tot.par_tache.get(&tache.id), Some(&20));
        assert_eq!(tot.jour_min, 45);
        assert_eq!(totaux(&conn, "2026-12-25").unwrap().jour_min, 0);
        // Supprimer la tâche garde la session (sans tâche).
        crate::modele::supprimer_tache(&conn, tache.id).unwrap();
        assert_eq!(toutes_les_sessions(&conn).unwrap()[0].tache_id, None);
    }
}
