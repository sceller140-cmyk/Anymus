//! Tâches, événements, priorités du jour, paramètres (V1).
//! Depuis la V2, une tâche peut être liée à un objectif (`objectif_id`).
//! Les erreurs de validation sont renvoyées sous forme de codes courts
//! (ex. `titre_vide`) que l'interface traduit en français ou en anglais.

use crate::db::{SQL_MAINTENANT, ecrire_parametre, lire_parametre};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const PRIORITES: [&str; 4] = ["basse", "normale", "elevee", "urgente"];
pub const STATUTS: [&str; 3] = ["a_faire", "en_cours", "termine"];

/// Paramètres modifiables depuis l'interface.
pub const PARAMETRES_PUBLICS: [&str; 11] = [
    "accent",
    "langue",
    "prenom",
    "objectif_long_terme",
    "animations",
    // V2.5, étape 11 : notifications, zone de notification, raccourci global.
    "notif_focus",
    "notif_matin",
    "heure_matin",
    "notif_evenements",
    "fermer_dans_zone",
    "raccourci_capture",
];
/// Valeurs par défaut des réglages de l'étape 11 (quand rien n'est enregistré).
pub const REGLAGES_PAR_DEFAUT: [(&str, &str); 6] = [
    ("notif_focus", "1"),
    ("notif_matin", "0"),
    ("heure_matin", "08:00"),
    ("notif_evenements", "0"),
    ("fermer_dans_zone", "0"),
    ("raccourci_capture", "Ctrl+Shift+Space"),
];

/// Un réglage, ou sa valeur par défaut.
pub fn reglage(conn: &Connection, cle: &str) -> String {
    lire_parametre(conn, cle)
        .or_else(|| REGLAGES_PAR_DEFAUT.iter().find(|(c, _)| *c == cle).map(|(_, v)| v.to_string()))
        .unwrap_or_default()
}
/// Animations de l'interface : toujours, en suivant le réglage de Windows, ou jamais.
pub const ANIMATIONS: [&str; 3] = ["toujours", "systeme", "jamais"];
/// Paramètres internes, conservés dans les sauvegardes JSON.
pub const PARAMETRES_INTERNES: [&str; 4] =
    ["demo_injectee", "objectif_long_terme_demo", "habitudes_initiales_creees", "accueil_guide"];

const LONGUEUR_TITRE_MAX: usize = 200;
const LONGUEUR_TEXTE_MAX: usize = 5000;

// ---------- Validation ----------

/// Date au format AAAA-MM-JJ, réellement existante (29 février compris).
pub fn date_valide(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return false;
    }
    let num = |a: usize, z: usize| s[a..z].parse::<u32>().ok();
    let (Some(a), Some(m), Some(j)) = (num(0, 4), num(5, 7), num(8, 10)) else {
        return false;
    };
    if !s[0..4].chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    let bissextile = (a % 4 == 0 && a % 100 != 0) || a % 400 == 0;
    let jours = match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if bissextile => 29,
        2 => 28,
        _ => return false,
    };
    (1..=jours).contains(&j) && a >= 1900
}

/// Heure au format HH:MM (24 h).
pub fn heure_valide(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() != 5 || b[2] != b':' {
        return false;
    }
    match (s[0..2].parse::<u32>(), s[3..5].parse::<u32>()) {
        (Ok(h), Ok(m)) => h < 24 && m < 60,
        _ => false,
    }
}

pub(crate) fn verifier_titre(titre: &str) -> Result<String, String> {
    let t = titre.trim();
    if t.is_empty() {
        return Err("titre_vide".into());
    }
    if t.chars().count() > LONGUEUR_TITRE_MAX {
        return Err("titre_trop_long".into());
    }
    Ok(t.to_string())
}

pub(crate) fn verifier_texte(texte: &str) -> Result<String, String> {
    if texte.chars().count() > LONGUEUR_TEXTE_MAX {
        return Err("texte_trop_long".into());
    }
    Ok(texte.trim().to_string())
}

pub(crate) fn optionnel(s: &Option<String>) -> Option<String> {
    s.as_ref()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

// ---------- Tâches ----------

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Tache {
    pub id: i64,
    pub titre: String,
    pub description: String,
    pub priorite: String,
    pub echeance: Option<String>,
    pub categorie: String,
    pub statut: String,
    pub position: i64,
    pub cree_le: String,
    pub modifie_le: String,
    pub termine_le: Option<String>,
    pub demo: bool,
    /// Objectif auquel la tâche contribue (V2). Absent des exports de la V1.
    #[serde(default)]
    pub objectif_id: Option<i64>,
    // V2.5 (étape 5) : planification dans la journée. Absents des exports plus anciens.
    /// Jour où la tâche est prévue (AAAA-MM-JJ), distinct de l'échéance.
    #[serde(default)]
    pub jour_planifie: Option<String>,
    #[serde(default)]
    pub heure_debut: Option<String>,
    #[serde(default)]
    pub heure_fin: Option<String>,
    #[serde(default)]
    pub duree_estimee_min: Option<i64>,
    /// Place parmi « les trois » du jour planifié (1 à 3).
    #[serde(default)]
    pub rang_du_jour: Option<i64>,
    /// Nombre de fois où le jour prévu a été repoussé à plus tard (V2.5, étape 10).
    #[serde(default)]
    pub nb_reports: i64,
}

/// Ce que l'interface envoie pour créer ou modifier une tâche.
#[derive(Deserialize, Clone, Debug, Default)]
pub struct SaisieTache {
    pub titre: String,
    #[serde(default)]
    pub description: String,
    pub priorite: String,
    pub echeance: Option<String>,
    #[serde(default)]
    pub categorie: String,
    pub statut: String,
    #[serde(default)]
    pub objectif_id: Option<i64>,
    #[serde(default)]
    pub jour_planifie: Option<String>,
    #[serde(default)]
    pub heure_debut: Option<String>,
    #[serde(default)]
    pub heure_fin: Option<String>,
    #[serde(default)]
    pub duree_estimee_min: Option<i64>,
    #[serde(default)]
    pub rang_du_jour: Option<i64>,
}

pub fn valider_tache(s: &SaisieTache) -> Result<SaisieTache, String> {
    let titre = verifier_titre(&s.titre)?;
    let description = verifier_texte(&s.description)?;
    if !PRIORITES.contains(&s.priorite.as_str()) {
        return Err("priorite_invalide".into());
    }
    if !STATUTS.contains(&s.statut.as_str()) {
        return Err("statut_invalide".into());
    }
    let echeance = optionnel(&s.echeance);
    if let Some(e) = &echeance {
        if !date_valide(e) {
            return Err("date_invalide".into());
        }
    }
    let categorie = s.categorie.trim().to_string();
    if categorie.chars().count() > 60 {
        return Err("categorie_trop_longue".into());
    }
    let jour_planifie = optionnel(&s.jour_planifie);
    if jour_planifie.as_deref().is_some_and(|j| !date_valide(j)) {
        return Err("date_invalide".into());
    }
    let debut = optionnel(&s.heure_debut);
    let fin = optionnel(&s.heure_fin);
    for h in [&debut, &fin].into_iter().flatten() {
        if !heure_valide(h) {
            return Err("heure_invalide".into());
        }
    }
    match (&debut, &fin) {
        (None, Some(_)) => return Err("fin_sans_debut".into()),
        (Some(d), Some(f)) if f <= d => return Err("fin_avant_debut".into()),
        _ => {}
    }
    if debut.is_some() && jour_planifie.is_none() {
        return Err("creneau_sans_jour".into());
    }
    if s.duree_estimee_min.is_some_and(|d| !(1..=1440).contains(&d)) {
        return Err("duree_invalide".into());
    }
    if let Some(r) = s.rang_du_jour {
        if !(1..=3).contains(&r) {
            return Err("rang_invalide".into());
        }
        if jour_planifie.is_none() {
            return Err("rang_sans_jour".into());
        }
    }
    Ok(SaisieTache {
        titre,
        description,
        priorite: s.priorite.clone(),
        echeance,
        categorie,
        statut: s.statut.clone(),
        objectif_id: s.objectif_id,
        jour_planifie,
        heure_debut: debut,
        heure_fin: fin,
        duree_estimee_min: s.duree_estimee_min,
        rang_du_jour: s.rang_du_jour,
    })
}

impl From<&Tache> for SaisieTache {
    fn from(t: &Tache) -> Self {
        SaisieTache {
            titre: t.titre.clone(),
            description: t.description.clone(),
            priorite: t.priorite.clone(),
            echeance: t.echeance.clone(),
            categorie: t.categorie.clone(),
            statut: t.statut.clone(),
            objectif_id: t.objectif_id,
            jour_planifie: t.jour_planifie.clone(),
            heure_debut: t.heure_debut.clone(),
            heure_fin: t.heure_fin.clone(),
            duree_estimee_min: t.duree_estimee_min,
            rang_du_jour: t.rang_du_jour,
        }
    }
}

/// L'objectif choisi doit exister.
fn verifier_objectif_lie(conn: &Connection, s: &SaisieTache) -> Result<(), String> {
    match s.objectif_id {
        Some(id) if !crate::objectifs::objectif_existe(conn, id)? => Err("objectif_introuvable".into()),
        _ => Ok(()),
    }
}

const COLONNES_TACHE: &str = "id, titre, description, priorite, echeance, categorie, statut, position,
                              cree_le, modifie_le, termine_le, demo, objectif_id,
                              jour_planifie, heure_debut, heure_fin, duree_estimee_min, rang_du_jour, nb_reports";

fn ligne_tache(r: &Row) -> rusqlite::Result<Tache> {
    Ok(Tache {
        id: r.get(0)?,
        titre: r.get(1)?,
        description: r.get(2)?,
        priorite: r.get(3)?,
        echeance: r.get(4)?,
        categorie: r.get(5)?,
        statut: r.get(6)?,
        position: r.get(7)?,
        cree_le: r.get(8)?,
        modifie_le: r.get(9)?,
        termine_le: r.get(10)?,
        demo: r.get::<_, i64>(11)? != 0,
        objectif_id: r.get(12)?,
        jour_planifie: r.get(13)?,
        heure_debut: r.get(14)?,
        heure_fin: r.get(15)?,
        duree_estimee_min: r.get(16)?,
        rang_du_jour: r.get(17)?,
        nb_reports: r.get(18)?,
    })
}

pub fn lister_taches(conn: &Connection) -> Result<Vec<Tache>, String> {
    let mut st = conn
        .prepare(&format!(
            "SELECT {COLONNES_TACHE} FROM taches ORDER BY statut, position, id"
        ))
        .map_err(|e| e.to_string())?;
    let lignes = st
        .query_map([], ligne_tache)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(lignes)
}

pub fn lire_tache(conn: &Connection, id: i64) -> Result<Tache, String> {
    conn.query_row(
        &format!("SELECT {COLONNES_TACHE} FROM taches WHERE id = ?1"),
        params![id],
        ligne_tache,
    )
    .optional()
    .map_err(|e| e.to_string())?
    .ok_or_else(|| "introuvable".to_string())
}

fn position_en_fin(conn: &Connection, statut: &str) -> Result<i64, String> {
    conn.query_row(
        "SELECT COALESCE(MAX(position), -1) + 1 FROM taches WHERE statut = ?1",
        params![statut],
        |r| r.get(0),
    )
    .map_err(|e| e.to_string())
}

pub fn creer_tache(conn: &Connection, saisie: &SaisieTache) -> Result<Tache, String> {
    let s = valider_tache(saisie)?;
    verifier_objectif_lie(conn, &s)?;
    let position = position_en_fin(conn, &s.statut)?;
    let termine = if s.statut == "termine" { SQL_MAINTENANT } else { "NULL" };
    conn.execute(
        &format!(
            "INSERT INTO taches (titre, description, priorite, echeance, categorie, statut, position,
                                 cree_le, modifie_le, termine_le, demo, objectif_id,
                                 jour_planifie, heure_debut, heure_fin, duree_estimee_min, rang_du_jour)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, {SQL_MAINTENANT}, {SQL_MAINTENANT}, {termine}, 0, ?8,
                     ?9, ?10, ?11, ?12, ?13)"
        ),
        params![
            s.titre, s.description, s.priorite, s.echeance, s.categorie, s.statut, position, s.objectif_id,
            s.jour_planifie, s.heure_debut, s.heure_fin, s.duree_estimee_min, s.rang_du_jour
        ],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    liberer_rang(conn, id, &s)?;
    lire_tache(conn, id)
}

pub fn modifier_tache(conn: &Connection, id: i64, saisie: &SaisieTache) -> Result<Tache, String> {
    let s = valider_tache(saisie)?;
    verifier_objectif_lie(conn, &s)?;
    let avant = lire_tache(conn, id)?;
    let (position, termine_sql) = if avant.statut == s.statut {
        (avant.position, "termine_le")
    } else if s.statut == "termine" {
        (position_en_fin(conn, &s.statut)?, SQL_MAINTENANT)
    } else {
        (position_en_fin(conn, &s.statut)?, "NULL")
    };
    // Un jour prévu repoussé à plus tard compte comme un report (pour le Bilan).
    let report = match (&avant.jour_planifie, &s.jour_planifie) {
        (Some(a), Some(b)) if b > a && avant.statut != "termine" => 1,
        _ => 0,
    };
    // Une tâche modifiée par l'utilisateur n'est plus une donnée d'exemple.
    conn.execute(
        &format!(
            "UPDATE taches SET titre = ?1, description = ?2, priorite = ?3, echeance = ?4,
                    categorie = ?5, statut = ?6, position = ?7, modifie_le = {SQL_MAINTENANT},
                    termine_le = {termine_sql}, demo = 0, objectif_id = ?9,
                    jour_planifie = ?10, heure_debut = ?11, heure_fin = ?12, duree_estimee_min = ?13,
                    rang_du_jour = ?14, nb_reports = nb_reports + ?15
             WHERE id = ?8"
        ),
        params![
            s.titre, s.description, s.priorite, s.echeance, s.categorie, s.statut, position, id, s.objectif_id,
            s.jour_planifie, s.heure_debut, s.heure_fin, s.duree_estimee_min, s.rang_du_jour, report
        ],
    )
    .map_err(|e| e.to_string())?;
    liberer_rang(conn, id, &s)?;
    lire_tache(conn, id)
}

/// Une seule tâche par place parmi « les trois » d'un jour : l'ancienne occupante la cède.
fn liberer_rang(conn: &Connection, id: i64, s: &SaisieTache) -> Result<(), String> {
    if let (Some(jour), Some(rang)) = (&s.jour_planifie, s.rang_du_jour) {
        conn.execute(
            "UPDATE taches SET rang_du_jour = NULL WHERE jour_planifie = ?1 AND rang_du_jour = ?2 AND id <> ?3",
            params![jour, rang, id],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Garde l'étiquette « exemple » après une simple manipulation (déplacer, planifier).
fn modifier_en_gardant_demo(conn: &Connection, id: i64, saisie: &SaisieTache, demo: bool) -> Result<Tache, String> {
    let t = modifier_tache(conn, id, saisie)?;
    if demo {
        conn.execute("UPDATE taches SET demo = 1 WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        return lire_tache(conn, id);
    }
    Ok(t)
}

/// Planifie (ou déplanifie) une tâche : jour prévu et place parmi « les trois ».
/// Changer de jour retire le créneau horaire et la place, qui n'ont de sens que pour l'ancien jour.
pub fn planifier_tache(conn: &Connection, id: i64, jour: Option<String>, rang: Option<i64>) -> Result<Tache, String> {
    let avant = lire_tache(conn, id)?;
    let mut s = SaisieTache::from(&avant);
    let jour = optionnel(&jour);
    if jour != avant.jour_planifie {
        s.heure_debut = None;
        s.heure_fin = None;
    }
    s.jour_planifie = jour;
    s.rang_du_jour = rang;
    modifier_en_gardant_demo(conn, id, &s, avant.demo)
}

/// Change uniquement l'état d'une tâche (glisser-déposer, flèches, « terminer »).
pub fn deplacer_tache(conn: &Connection, id: i64, statut: &str) -> Result<Tache, String> {
    let avant = lire_tache(conn, id)?;
    let mut saisie = SaisieTache::from(&avant);
    saisie.statut = statut.to_string();
    // Un simple déplacement ne retire pas l'étiquette « exemple ».
    modifier_en_gardant_demo(conn, id, &saisie, avant.demo)
}

pub fn supprimer_tache(conn: &Connection, id: i64) -> Result<(), String> {
    let n = conn
        .execute("DELETE FROM taches WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    Ok(())
}

// ---------- Événements ----------

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Evenement {
    pub id: i64,
    pub titre: String,
    pub description: String,
    pub date: String,
    pub heure_debut: Option<String>,
    pub heure_fin: Option<String>,
    pub cree_le: String,
    pub modifie_le: String,
    pub demo: bool,
}

#[derive(Deserialize, Clone, Debug)]
pub struct SaisieEvenement {
    pub titre: String,
    #[serde(default)]
    pub description: String,
    pub date: String,
    pub heure_debut: Option<String>,
    pub heure_fin: Option<String>,
}

pub fn valider_evenement(s: &SaisieEvenement) -> Result<SaisieEvenement, String> {
    let titre = verifier_titre(&s.titre)?;
    let description = verifier_texte(&s.description)?;
    let date = s.date.trim().to_string();
    if !date_valide(&date) {
        return Err("date_invalide".into());
    }
    let debut = optionnel(&s.heure_debut);
    let fin = optionnel(&s.heure_fin);
    for h in [&debut, &fin].into_iter().flatten() {
        if !heure_valide(h) {
            return Err("heure_invalide".into());
        }
    }
    match (&debut, &fin) {
        (None, Some(_)) => return Err("fin_sans_debut".into()),
        (Some(d), Some(f)) if f <= d => return Err("fin_avant_debut".into()),
        _ => {}
    }
    Ok(SaisieEvenement {
        titre,
        description,
        date,
        heure_debut: debut,
        heure_fin: fin,
    })
}

const COLONNES_EVENEMENT: &str =
    "id, titre, description, date, heure_debut, heure_fin, cree_le, modifie_le, demo";

fn ligne_evenement(r: &Row) -> rusqlite::Result<Evenement> {
    Ok(Evenement {
        id: r.get(0)?,
        titre: r.get(1)?,
        description: r.get(2)?,
        date: r.get(3)?,
        heure_debut: r.get(4)?,
        heure_fin: r.get(5)?,
        cree_le: r.get(6)?,
        modifie_le: r.get(7)?,
        demo: r.get::<_, i64>(8)? != 0,
    })
}

pub fn lister_evenements(conn: &Connection) -> Result<Vec<Evenement>, String> {
    let mut st = conn
        .prepare(&format!(
            "SELECT {COLONNES_EVENEMENT} FROM evenements
             ORDER BY date, heure_debut IS NOT NULL, heure_debut, id"
        ))
        .map_err(|e| e.to_string())?;
    let lignes = st
        .query_map([], ligne_evenement)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(lignes)
}

fn lire_evenement(conn: &Connection, id: i64) -> Result<Evenement, String> {
    conn.query_row(
        &format!("SELECT {COLONNES_EVENEMENT} FROM evenements WHERE id = ?1"),
        params![id],
        ligne_evenement,
    )
    .optional()
    .map_err(|e| e.to_string())?
    .ok_or_else(|| "introuvable".to_string())
}

pub fn creer_evenement(conn: &Connection, saisie: &SaisieEvenement) -> Result<Evenement, String> {
    let s = valider_evenement(saisie)?;
    conn.execute(
        &format!(
            "INSERT INTO evenements (titre, description, date, heure_debut, heure_fin, cree_le, modifie_le, demo)
             VALUES (?1, ?2, ?3, ?4, ?5, {SQL_MAINTENANT}, {SQL_MAINTENANT}, 0)"
        ),
        params![s.titre, s.description, s.date, s.heure_debut, s.heure_fin],
    )
    .map_err(|e| e.to_string())?;
    lire_evenement(conn, conn.last_insert_rowid())
}

pub fn modifier_evenement(
    conn: &Connection,
    id: i64,
    saisie: &SaisieEvenement,
) -> Result<Evenement, String> {
    let s = valider_evenement(saisie)?;
    let n = conn
        .execute(
            &format!(
                "UPDATE evenements SET titre = ?1, description = ?2, date = ?3, heure_debut = ?4,
                        heure_fin = ?5, modifie_le = {SQL_MAINTENANT}, demo = 0
                 WHERE id = ?6"
            ),
            params![s.titre, s.description, s.date, s.heure_debut, s.heure_fin, id],
        )
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    lire_evenement(conn, id)
}

pub fn supprimer_evenement(conn: &Connection, id: i64) -> Result<(), String> {
    let n = conn
        .execute("DELETE FROM evenements WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    Ok(())
}

// ---------- Priorités du jour ----------

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Priorite {
    pub date: String,
    pub rang: i64,
    pub texte: String,
    pub faite: bool,
}

// Depuis la V2.5 (étape 5), les priorités sont de vraies tâches (`rang_du_jour`). La table reste
// pour l'historique et la lecture des anciennes sauvegardes ; ces fonctions servent aux tests.

/// Toujours trois priorités (vides si rien n'est encore saisi).
#[cfg(test)]
pub fn lister_priorites(conn: &Connection, date: &str) -> Result<Vec<Priorite>, String> {
    if !date_valide(date) {
        return Err("date_invalide".into());
    }
    let mut res = Vec::new();
    for rang in 1..=3 {
        let p = conn
            .query_row(
                "SELECT texte, faite FROM priorites_jour WHERE date = ?1 AND rang = ?2",
                params![date, rang],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)? != 0)),
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let (texte, faite) = p.unwrap_or_default();
        res.push(Priorite {
            date: date.to_string(),
            rang,
            texte,
            faite,
        });
    }
    Ok(res)
}

#[cfg(test)]
pub fn definir_priorite(conn: &Connection, p: &Priorite) -> Result<Priorite, String> {
    if !date_valide(&p.date) {
        return Err("date_invalide".into());
    }
    if !(1..=3).contains(&p.rang) {
        return Err("rang_invalide".into());
    }
    let texte = p.texte.trim().to_string();
    if texte.chars().count() > LONGUEUR_TITRE_MAX {
        return Err("titre_trop_long".into());
    }
    // Une priorité vide ne peut pas être cochée.
    let faite = p.faite && !texte.is_empty();
    if texte.is_empty() {
        conn.execute(
            "DELETE FROM priorites_jour WHERE date = ?1 AND rang = ?2",
            params![p.date, p.rang],
        )
        .map_err(|e| e.to_string())?;
    } else {
        conn.execute(
            "INSERT INTO priorites_jour (date, rang, texte, faite) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(date, rang) DO UPDATE SET texte = excluded.texte, faite = excluded.faite",
            params![p.date, p.rang, texte, faite as i64],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(Priorite {
        date: p.date.clone(),
        rang: p.rang,
        texte,
        faite,
    })
}

pub fn toutes_les_priorites(conn: &Connection) -> Result<Vec<Priorite>, String> {
    let mut st = conn
        .prepare("SELECT date, rang, texte, faite FROM priorites_jour ORDER BY date, rang")
        .map_err(|e| e.to_string())?;
    let lignes = st
        .query_map([], |r| {
            Ok(Priorite {
                date: r.get(0)?,
                rang: r.get(1)?,
                texte: r.get(2)?,
                faite: r.get::<_, i64>(3)? != 0,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(lignes)
}

// ---------- Paramètres ----------

pub fn lire_parametres(conn: &Connection) -> Result<BTreeMap<String, String>, String> {
    let mut st = conn
        .prepare("SELECT cle, valeur FROM parametres")
        .map_err(|e| e.to_string())?;
    let map = st
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?
        .collect::<Result<BTreeMap<_, _>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(map)
}

/// Les quatre accents de la V2.5 (liste de référence, vérifiée par les tests).
#[allow(dead_code)]
pub const ACCENTS: [&str; 4] = ["or", "platine", "jade", "indigo"];

/// Accent actuel correspondant à une valeur enregistrée, y compris les six
/// anciens accents (V1/V2) : rouge → or ; violet, bleu, cyan → indigo ; vert → jade.
pub fn convertir_accent(valeur: &str) -> Option<&'static str> {
    match valeur {
        "or" | "rouge" => Some("or"),
        "platine" => Some("platine"),
        "jade" | "vert" => Some("jade"),
        "indigo" | "violet" | "bleu" | "cyan" => Some("indigo"),
        _ => None,
    }
}

/// Valeur à enregistrer pour un paramètre (seul l'accent est converti).
pub fn normaliser_parametre<'a>(cle: &str, valeur: &'a str) -> &'a str {
    match cle {
        "accent" => convertir_accent(valeur).unwrap_or(valeur),
        _ => valeur,
    }
}
pub const LANGUES: [&str; 2] = ["fr", "en"];

pub fn valider_parametre(cle: &str, valeur: &str) -> Result<(), String> {
    match cle {
        "accent" if convertir_accent(valeur).is_none() => Err("valeur_invalide".into()),
        "langue" if !LANGUES.contains(&valeur) => Err("valeur_invalide".into()),
        "animations" if !ANIMATIONS.contains(&valeur) => Err("valeur_invalide".into()),
        "prenom" if valeur.chars().count() > 60 => Err("titre_trop_long".into()),
        "notif_focus" | "notif_matin" | "notif_evenements" | "fermer_dans_zone" if valeur != "0" && valeur != "1" => {
            Err("valeur_invalide".into())
        }
        "heure_matin" if !heure_valide(valeur) => Err("heure_invalide".into()),
        "raccourci_capture" if valeur.is_empty() || valeur.chars().count() > 60 => Err("raccourci_invalide".into()),
        "objectif_long_terme" if valeur.chars().count() > 500 => Err("texte_trop_long".into()),
        c if PARAMETRES_PUBLICS.contains(&c) => Ok(()),
        _ => Err("parametre_inconnu".into()),
    }
}

pub fn definir_parametre(conn: &Connection, cle: &str, valeur: &str) -> Result<(), String> {
    let valeur = normaliser_parametre(cle, valeur.trim());
    valider_parametre(cle, valeur)?;
    ecrire_parametre(conn, cle, valeur)?;
    if cle == "objectif_long_terme" {
        // Texte saisi par l'utilisateur : ce n'est plus un exemple.
        ecrire_parametre(conn, "objectif_long_terme_demo", "0")?;
    }
    Ok(())
}

// ---------- Données d'exemple ----------

#[derive(Serialize, Debug)]
pub struct ResumeDemo {
    pub taches: i64,
    pub evenements: i64,
    pub objectif: bool,
}

pub fn compter_demo(conn: &Connection) -> Result<ResumeDemo, String> {
    let c = |table: &str| -> Result<i64, String> {
        conn.query_row(
            &format!("SELECT COUNT(*) FROM {table} WHERE demo = 1"),
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
    };
    Ok(ResumeDemo {
        taches: c("taches")?,
        evenements: c("evenements")?,
        objectif: lire_parametre(conn, "objectif_long_terme_demo").as_deref() == Some("1"),
    })
}

/// Efface uniquement les données marquées comme exemples. Elles ne reviendront pas.
pub fn effacer_demo(conn: &mut Connection) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM taches WHERE demo = 1", [])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM evenements WHERE demo = 1", [])
        .map_err(|e| e.to_string())?;
    if lire_parametre(&tx, "objectif_long_terme_demo").as_deref() == Some("1") {
        tx.execute(
            "DELETE FROM parametres WHERE cle IN ('objectif_long_terme','objectif_long_terme_demo')",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    ecrire_parametre(&tx, "demo_injectee", "1")?;
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::db::{Chemins, tests_outils::ouvrir_avec_exemples, tests_outils::dossier_temp};

    pub fn saisie(titre: &str, statut: &str) -> SaisieTache {
        SaisieTache {
            titre: titre.into(),
            description: String::new(),
            priorite: "normale".into(),
            echeance: Some("2026-12-20".into()),
            categorie: "Test".into(),
            statut: statut.into(),
            objectif_id: None,
            jour_planifie: None,
            heure_debut: None,
            heure_fin: None,
            duree_estimee_min: None,
            rang_du_jour: None,
        }
    }

    #[test]
    fn planifier_et_les_trois_du_jour() {
        let d = dossier_temp("planifier");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let a = creer_tache(&conn, &saisie("A", "a_faire")).unwrap();
        let b = creer_tache(&conn, &saisie("B", "a_faire")).unwrap();
        assert_eq!(planifier_tache(&conn, a.id, None, Some(1)).unwrap_err(), "rang_sans_jour");
        assert_eq!(planifier_tache(&conn, a.id, Some("2026-12-24".into()), Some(4)).unwrap_err(), "rang_invalide");
        let a = planifier_tache(&conn, a.id, Some("2026-12-24".into()), Some(1)).unwrap();
        assert_eq!((a.jour_planifie.as_deref(), a.rang_du_jour), (Some("2026-12-24"), Some(1)));
        // B prend la place 1 : A la cède mais reste prévue ce jour-là.
        planifier_tache(&conn, b.id, Some("2026-12-24".into()), Some(1)).unwrap();
        let a = lire_tache(&conn, a.id).unwrap();
        assert_eq!((a.jour_planifie.as_deref(), a.rang_du_jour), (Some("2026-12-24"), None));
        // Créneau, puis report au lendemain : le créneau tombe, le reste est gardé.
        let mut s = SaisieTache::from(&a);
        s.heure_debut = Some("14:00".into());
        s.heure_fin = Some("15:30".into());
        s.duree_estimee_min = Some(90);
        let a = modifier_tache(&conn, a.id, &s).unwrap();
        assert_eq!(a.heure_fin.as_deref(), Some("15:30"));
        let a = planifier_tache(&conn, a.id, Some("2026-12-25".into()), None).unwrap();
        assert_eq!((a.heure_debut, a.duree_estimee_min), (None, Some(90)));
        // Retirer la date (« sans date »).
        let a = planifier_tache(&conn, a.id, None, None).unwrap();
        assert!(a.jour_planifie.is_none());
        let mut s = SaisieTache::from(&a);
        s.heure_debut = Some("09:00".into());
        assert_eq!(modifier_tache(&conn, a.id, &s).unwrap_err(), "creneau_sans_jour");
        // Cocher garde la planification.
        let b = deplacer_tache(&conn, b.id, "termine").unwrap();
        assert_eq!(b.rang_du_jour, Some(1));
    }

    #[test]
    fn dates_et_heures() {
        assert!(date_valide("2028-02-29"));
        assert!(!date_valide("2027-02-29"));
        assert!(!date_valide("2026-13-01"));
        assert!(!date_valide("2026-1-01"));
        assert!(heure_valide("23:59"));
        assert!(!heure_valide("24:00"));
    }

    #[test]
    fn cycle_de_vie_d_une_tache() {
        let d = dossier_temp("tache");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        assert_eq!(creer_tache(&conn, &saisie("  ", "a_faire")).unwrap_err(), "titre_vide");
        let t = creer_tache(&conn, &saisie("Écrire", "a_faire")).unwrap();
        assert!(!t.demo && t.termine_le.is_none());
        let t = deplacer_tache(&conn, t.id, "termine").unwrap();
        assert_eq!(t.statut, "termine");
        assert!(t.termine_le.is_some());
        let t = deplacer_tache(&conn, t.id, "en_cours").unwrap();
        assert!(t.termine_le.is_none());
        let mut s = saisie("Écrire le rapport", "en_cours");
        s.priorite = "urgente".into();
        let t = modifier_tache(&conn, t.id, &s).unwrap();
        assert_eq!(t.titre, "Écrire le rapport");
        assert_eq!(t.priorite, "urgente");
        supprimer_tache(&conn, t.id).unwrap();
        assert_eq!(lire_tache(&conn, t.id).unwrap_err(), "introuvable");
    }

    #[test]
    fn evenements_valides_et_invalides() {
        let d = dossier_temp("evenement");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let mut s = SaisieEvenement {
            titre: "Réunion".into(),
            description: String::new(),
            date: "2026-12-18".into(),
            heure_debut: Some("10:00".into()),
            heure_fin: Some("09:00".into()),
        };
        assert_eq!(creer_evenement(&conn, &s).unwrap_err(), "fin_avant_debut");
        s.heure_fin = Some("11:00".into());
        let e = creer_evenement(&conn, &s).unwrap();
        s.titre = "Réunion d'équipe".into();
        let e2 = modifier_evenement(&conn, e.id, &s).unwrap();
        assert_eq!(e2.titre, "Réunion d'équipe");
        supprimer_evenement(&conn, e.id).unwrap();
    }

    #[test]
    fn priorites_et_parametres() {
        let d = dossier_temp("prio");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let p = Priorite { date: "2026-12-16".into(), rang: 2, texte: "Sport".into(), faite: true };
        definir_priorite(&conn, &p).unwrap();
        let l = lister_priorites(&conn, "2026-12-16").unwrap();
        assert_eq!(l.len(), 3);
        assert_eq!(l[1].texte, "Sport");
        assert!(l[1].faite && l[0].texte.is_empty());
        assert!(definir_parametre(&conn, "accent", "rose").is_err());
        assert!(definir_parametre(&conn, "animations", "parfois").is_err());
        definir_parametre(&conn, "animations", "systeme").unwrap();
        assert_eq!(lire_parametre(&conn, "animations").as_deref(), Some("systeme"));
        for a in ACCENTS {
            assert_eq!(convertir_accent(a), Some(a));
        }
        definir_parametre(&conn, "accent", "jade").unwrap();
        // Un ancien accent est accepté et converti.
        definir_parametre(&conn, "accent", "cyan").unwrap();
        assert_eq!(lire_parametre(&conn, "accent").as_deref(), Some("indigo"));
        definir_parametre(&conn, "objectif_long_terme", "Mon but").unwrap();
        assert!(!compter_demo(&conn).unwrap().objectif);
    }

    #[test]
    fn effacer_demo_ne_touche_pas_aux_donnees_utilisateur() {
        let d = dossier_temp("demo");
        let chemins = Chemins::depuis_dossier(&d);
        let (mut conn, _) = ouvrir_avec_exemples(&chemins).unwrap();
        creer_tache(&conn, &saisie("À moi", "a_faire")).unwrap();
        let r = compter_demo(&conn).unwrap();
        assert_eq!((r.taches, r.evenements, r.objectif), (6, 4, true));
        effacer_demo(&mut conn).unwrap();
        drop(conn);
        let (conn, _) = ouvrir_avec_exemples(&chemins).unwrap();
        let r = compter_demo(&conn).unwrap();
        assert_eq!((r.taches, r.evenements, r.objectif), (0, 0, false));
        assert_eq!(lister_taches(&conn).unwrap().len(), 1);
    }
}
