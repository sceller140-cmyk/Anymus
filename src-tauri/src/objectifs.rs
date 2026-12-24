//! Objectifs (V2.5, étape 7) : des caps (buts de fond) et leurs jalons datés.
//!
//! - Un cap n'a pas de parent ; un jalon appartient à un cap et a une date cible (date_fin).
//!   Un jalon ne peut pas avoir de jalons : aucune boucle n'est possible.
//! - La colonne `niveau` (long terme, annuel, mensuel, hebdomadaire de la V2) reste comme historique.
//! - Chaque objectif a des étapes (petites cases à cocher) et des tâches liées.
//! - Progression d'un cap : ses étapes, ses tâches terminées et ses jalons atteints, à parts égales ;
//!   celle d'un jalon : ses étapes et ses tâches. L'ajustement manuel remplace le calcul.

use crate::db::SQL_MAINTENANT;
use crate::modele::{date_valide, optionnel, verifier_texte, verifier_titre};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const NIVEAUX: [&str; 4] = ["long_terme", "annuel", "mensuel", "hebdomadaire"];
pub const STATUTS_OBJECTIF: [&str; 4] = ["en_cours", "en_pause", "atteint", "abandonne"];
pub const TYPES_OBJECTIF: [&str; 2] = ["cap", "jalon"];

fn type_cap() -> String {
    "cap".into()
}

/// Niveau historique donné aux nouveaux objectifs (la colonne reste obligatoire dans la base).
fn niveau_par_defaut(type_: &str) -> &'static str {
    if type_ == "jalon" { "mensuel" } else { "long_terme" }
}

/// Rang du niveau : 0 pour le long terme, 3 pour l'hebdomadaire.
pub fn rang_niveau(niveau: &str) -> Option<usize> {
    NIVEAUX.iter().position(|n| *n == niveau)
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Objectif {
    pub id: i64,
    pub parent_id: Option<i64>,
    /// « cap » ou « jalon ». Absent des sauvegardes d'avant la V2.5 : « cap » par défaut, puis
    /// converti à l'import comme par la migration 5.
    #[serde(rename = "type", default = "type_cap")]
    pub type_: String,
    pub niveau: String,
    pub titre: String,
    pub description: String,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub statut: String,
    pub progression_manuelle: Option<i64>,
    pub important: bool,
    pub cree_le: String,
    pub modifie_le: String,
    /// Quand le statut est passé à « atteint » (V2.5, étape 10). Absent des sauvegardes plus anciennes.
    #[serde(default)]
    pub atteint_le: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Etape {
    pub id: i64,
    pub objectif_id: i64,
    pub titre: String,
    pub faite: bool,
    pub position: i64,
}

/// Objectif tel qu'affiché : avec ses étapes et sa progression calculée.
#[derive(Serialize, Debug)]
pub struct ObjectifDetaille {
    #[serde(flatten)]
    pub objectif: Objectif,
    pub etapes: Vec<Etape>,
    /// Progression affichée (0 à 100).
    pub progression: i64,
    /// Progression calculée automatiquement (None s'il n'y a rien pour la calculer).
    pub progression_auto: Option<i64>,
    pub taches_liees: i64,
    pub taches_terminees: i64,
}

#[derive(Deserialize, Clone, Debug)]
pub struct SaisieObjectif {
    pub parent_id: Option<i64>,
    #[serde(rename = "type", default = "type_cap")]
    pub type_: String,
    /// Historique : vide = niveau par défaut (ou celui déjà enregistré, en modification).
    #[serde(default)]
    pub niveau: String,
    pub titre: String,
    #[serde(default)]
    pub description: String,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub statut: String,
    pub progression_manuelle: Option<i64>,
    #[serde(default)]
    pub important: bool,
}

/// Vérifications qui ne dépendent pas de la base.
pub fn valider_objectif(s: &SaisieObjectif) -> Result<SaisieObjectif, String> {
    let titre = verifier_titre(&s.titre)?;
    let description = verifier_texte(&s.description)?;
    if !TYPES_OBJECTIF.contains(&s.type_.as_str()) {
        return Err("type_invalide".into());
    }
    let niveau = s.niveau.clone();
    if !niveau.is_empty() && rang_niveau(&niveau).is_none() {
        return Err("niveau_invalide".into());
    }
    if !STATUTS_OBJECTIF.contains(&s.statut.as_str()) {
        return Err("statut_invalide".into());
    }
    let date_debut = optionnel(&s.date_debut);
    let date_fin = optionnel(&s.date_fin);
    for d in [&date_debut, &date_fin].into_iter().flatten() {
        if !date_valide(d) {
            return Err("date_invalide".into());
        }
    }
    if let (Some(d), Some(f)) = (&date_debut, &date_fin) {
        if f < d {
            return Err("date_fin_avant_debut".into());
        }
    }
    if let Some(p) = s.progression_manuelle {
        if !(0..=100).contains(&p) {
            return Err("progression_invalide".into());
        }
    }
    Ok(SaisieObjectif {
        parent_id: s.parent_id,
        type_: s.type_.clone(),
        niveau,
        titre,
        description,
        date_debut,
        date_fin,
        statut: s.statut.clone(),
        progression_manuelle: s.progression_manuelle,
        important: s.important,
    })
}

const COLONNES: &str = "id, parent_id, niveau, titre, description, date_debut, date_fin, statut,
                        progression_manuelle, important, cree_le, modifie_le, type, atteint_le";

fn ligne_objectif(r: &Row) -> rusqlite::Result<Objectif> {
    Ok(Objectif {
        id: r.get(0)?,
        parent_id: r.get(1)?,
        niveau: r.get(2)?,
        titre: r.get(3)?,
        description: r.get(4)?,
        date_debut: r.get(5)?,
        date_fin: r.get(6)?,
        statut: r.get(7)?,
        progression_manuelle: r.get(8)?,
        important: r.get::<_, i64>(9)? != 0,
        cree_le: r.get(10)?,
        modifie_le: r.get(11)?,
        type_: r.get(12)?,
        atteint_le: r.get(13)?,
    })
}

pub fn tous_les_objectifs(conn: &Connection) -> Result<Vec<Objectif>, String> {
    let mut st = conn
        .prepare(&format!("SELECT {COLONNES} FROM objectifs ORDER BY id"))
        .map_err(|e| e.to_string())?;
    st.query_map([], ligne_objectif)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

pub fn toutes_les_etapes(conn: &Connection) -> Result<Vec<Etape>, String> {
    let mut st = conn
        .prepare("SELECT id, objectif_id, titre, faite, position FROM etapes_objectif ORDER BY objectif_id, position, id")
        .map_err(|e| e.to_string())?;
    st.query_map([], |r| {
        Ok(Etape {
            id: r.get(0)?,
            objectif_id: r.get(1)?,
            titre: r.get(2)?,
            faite: r.get::<_, i64>(3)? != 0,
            position: r.get(4)?,
        })
    })
    .map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>()
    .map_err(|e| e.to_string())
}

fn lire_objectif(conn: &Connection, id: i64) -> Result<Objectif, String> {
    conn.query_row(
        &format!("SELECT {COLONNES} FROM objectifs WHERE id = ?1"),
        params![id],
        ligne_objectif,
    )
    .optional()
    .map_err(|e| e.to_string())?
    .ok_or_else(|| "introuvable".to_string())
}

/// Calcule la progression de chaque objectif.
/// Éléments comptés à parts égales : chaque étape (0 ou 1), chaque tâche liée (0 ou 1) et, pour un
/// cap, chaque jalon non abandonné (1 s'il est atteint, sinon 0). Un objectif « atteint » vaut 100 %.
pub fn calculer_progressions(
    objectifs: &[Objectif],
    etapes: &[Etape],
    taches: &[(i64, bool)], // (objectif_id, terminée)
) -> HashMap<i64, (i64, Option<i64>)> {
    let mut elements: HashMap<i64, Vec<f64>> = HashMap::new();
    for e in etapes {
        elements.entry(e.objectif_id).or_default().push(if e.faite { 1.0 } else { 0.0 });
    }
    for (oid, fini) in taches {
        elements.entry(*oid).or_default().push(if *fini { 1.0 } else { 0.0 });
    }
    let par_id: HashMap<i64, &Objectif> = objectifs.iter().map(|o| (o.id, o)).collect();
    let mut enfants: HashMap<i64, Vec<i64>> = HashMap::new();
    for o in objectifs {
        if let Some(p) = o.parent_id {
            enfants.entry(p).or_default().push(o.id);
        }
    }
    let mut res: HashMap<i64, (i64, Option<i64>)> = HashMap::new();
    for o in objectifs {
        let mut valeurs = elements.get(&o.id).cloned().unwrap_or_default();
        for e in enfants.get(&o.id).into_iter().flatten() {
            match par_id.get(e) {
                Some(j) if j.statut == "abandonne" => {}
                Some(j) => valeurs.push(if j.statut == "atteint" { 1.0 } else { 0.0 }),
                None => {}
            }
        }
        let auto = if valeurs.is_empty() {
            None
        } else {
            Some((valeurs.iter().sum::<f64>() / valeurs.len() as f64 * 100.0).round() as i64)
        };
        let finale = if o.statut == "atteint" {
            100
        } else {
            o.progression_manuelle.or(auto).unwrap_or(0)
        };
        res.insert(o.id, (finale, auto));
    }
    res
}

pub fn lister_objectifs(conn: &Connection) -> Result<Vec<ObjectifDetaille>, String> {
    let objectifs = tous_les_objectifs(conn)?;
    let etapes = toutes_les_etapes(conn)?;
    let mut st = conn
        .prepare("SELECT objectif_id, statut = 'termine' FROM taches WHERE objectif_id IS NOT NULL")
        .map_err(|e| e.to_string())?;
    let taches: Vec<(i64, bool)> = st
        .query_map([], |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0)))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    let progressions = calculer_progressions(&objectifs, &etapes, &taches);
    Ok(objectifs
        .into_iter()
        .map(|o| {
            let (progression, progression_auto) = progressions.get(&o.id).copied().unwrap_or((0, None));
            let liees: Vec<&(i64, bool)> = taches.iter().filter(|(id, _)| *id == o.id).collect();
            ObjectifDetaille {
                etapes: etapes.iter().filter(|e| e.objectif_id == o.id).cloned().collect(),
                progression,
                progression_auto,
                taches_liees: liees.len() as i64,
                taches_terminees: liees.iter().filter(|(_, f)| *f).count() as i64,
                objectif: o,
            }
        })
        .collect())
}

/// Règles des caps et des jalons, vérifiées à la création et à la modification.
fn verifier_cap_ou_jalon(conn: &Connection, id: Option<i64>, s: &SaisieObjectif) -> Result<(), String> {
    if s.type_ == "cap" {
        if s.parent_id.is_some() {
            return Err("parent_invalide".into());
        }
        return Ok(());
    }
    let pid = s.parent_id.ok_or("jalon_sans_cap")?;
    if Some(pid) == id {
        return Err("parent_invalide".into());
    }
    let parent = lire_objectif(conn, pid).map_err(|_| "parent_invalide".to_string())?;
    if parent.type_ != "cap" {
        return Err("parent_invalide".into());
    }
    if s.date_fin.is_none() {
        return Err("jalon_sans_date".into());
    }
    // Un cap qui a des jalons ne peut pas devenir un jalon.
    if let Some(id) = id {
        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM objectifs WHERE parent_id = ?1", params![id], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        if n > 0 {
            return Err("cap_avec_jalons".into());
        }
    }
    Ok(())
}

pub fn creer_objectif(conn: &Connection, saisie: &SaisieObjectif) -> Result<Objectif, String> {
    let mut s = valider_objectif(saisie)?;
    verifier_cap_ou_jalon(conn, None, &s)?;
    if s.niveau.is_empty() {
        s.niveau = niveau_par_defaut(&s.type_).into();
    }
    conn.execute(
        &format!(
            "INSERT INTO objectifs (parent_id, type, niveau, titre, description, date_debut, date_fin, statut,
                                    progression_manuelle, important, cree_le, modifie_le, atteint_le)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, {SQL_MAINTENANT}, {SQL_MAINTENANT},
                     CASE WHEN ?8 = 'atteint' THEN {SQL_MAINTENANT} END)"
        ),
        params![
            s.parent_id, s.type_, s.niveau, s.titre, s.description, s.date_debut, s.date_fin, s.statut,
            s.progression_manuelle, s.important as i64
        ],
    )
    .map_err(|e| e.to_string())?;
    lire_objectif(conn, conn.last_insert_rowid())
}

pub fn modifier_objectif(conn: &Connection, id: i64, saisie: &SaisieObjectif) -> Result<Objectif, String> {
    let mut s = valider_objectif(saisie)?;
    let avant = lire_objectif(conn, id)?;
    verifier_cap_ou_jalon(conn, Some(id), &s)?;
    if s.niveau.is_empty() {
        // Le niveau historique est gardé tant que le type ne change pas.
        s.niveau = if avant.type_ == s.type_ { avant.niveau } else { niveau_par_defaut(&s.type_).into() };
    }
    conn.execute(
        &format!(
            "UPDATE objectifs SET parent_id = ?1, type = ?2, niveau = ?3, titre = ?4, description = ?5,
                    date_debut = ?6, date_fin = ?7, statut = ?8, progression_manuelle = ?9,
                    important = ?10, modifie_le = {SQL_MAINTENANT},
                    atteint_le = CASE WHEN ?8 = 'atteint' THEN COALESCE(atteint_le, {SQL_MAINTENANT}) END
             WHERE id = ?11"
        ),
        params![
            s.parent_id, s.type_, s.niveau, s.titre, s.description, s.date_debut, s.date_fin, s.statut,
            s.progression_manuelle, s.important as i64, id
        ],
    )
    .map_err(|e| e.to_string())?;
    lire_objectif(conn, id)
}

/// Supprime l'objectif et ses étapes. Ses tâches et les rituels qui le servent sont conservés,
/// simplement détachés (clés étrangères `ON DELETE SET NULL`). Les jalons d'un cap supprimé
/// deviennent des caps (un jalon ne reste jamais sans cap).
pub fn supprimer_objectif(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("UPDATE objectifs SET type = 'cap', parent_id = NULL WHERE parent_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    let n = conn
        .execute("DELETE FROM objectifs WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    Ok(())
}

pub fn objectif_existe(conn: &Connection, id: i64) -> Result<bool, String> {
    conn.query_row("SELECT 1 FROM objectifs WHERE id = ?1", params![id], |_| Ok(()))
        .optional()
        .map(|o| o.is_some())
        .map_err(|e| e.to_string())
}

// ---------- Étapes ----------

fn lire_etape(conn: &Connection, id: i64) -> Result<Etape, String> {
    conn.query_row(
        "SELECT id, objectif_id, titre, faite, position FROM etapes_objectif WHERE id = ?1",
        params![id],
        |r| {
            Ok(Etape {
                id: r.get(0)?,
                objectif_id: r.get(1)?,
                titre: r.get(2)?,
                faite: r.get::<_, i64>(3)? != 0,
                position: r.get(4)?,
            })
        },
    )
    .optional()
    .map_err(|e| e.to_string())?
    .ok_or_else(|| "introuvable".to_string())
}

pub fn ajouter_etape(conn: &Connection, objectif_id: i64, titre: &str) -> Result<Etape, String> {
    let titre = verifier_titre(titre)?;
    if !objectif_existe(conn, objectif_id)? {
        return Err("introuvable".into());
    }
    conn.execute(
        "INSERT INTO etapes_objectif (objectif_id, titre, faite, position)
         VALUES (?1, ?2, 0, (SELECT COALESCE(MAX(position), -1) + 1 FROM etapes_objectif WHERE objectif_id = ?1))",
        params![objectif_id, titre],
    )
    .map_err(|e| e.to_string())?;
    lire_etape(conn, conn.last_insert_rowid())
}

pub fn modifier_etape(conn: &Connection, id: i64, titre: &str, faite: bool) -> Result<Etape, String> {
    let titre = verifier_titre(titre)?;
    let n = conn
        .execute(
            "UPDATE etapes_objectif SET titre = ?1, faite = ?2 WHERE id = ?3",
            params![titre, faite as i64, id],
        )
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    lire_etape(conn, id)
}

pub fn supprimer_etape(conn: &Connection, id: i64) -> Result<(), String> {
    let n = conn
        .execute("DELETE FROM etapes_objectif WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    Ok(())
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};
    use crate::modele::{SaisieTache, creer_tache, deplacer_tache, lire_tache};

    /// Un cap (sans parent) ou un jalon (avec le cap parent).
    pub fn saisie(titre: &str, parent_id: Option<i64>) -> SaisieObjectif {
        SaisieObjectif {
            parent_id,
            type_: if parent_id.is_some() { "jalon".into() } else { "cap".into() },
            niveau: String::new(),
            titre: titre.into(),
            description: String::new(),
            date_debut: Some("2026-01-01".into()),
            date_fin: Some("2026-12-31".into()),
            statut: "en_cours".into(),
            progression_manuelle: None,
            important: false,
        }
    }

    fn progression(conn: &Connection, id: i64) -> (i64, Option<i64>) {
        let o = lister_objectifs(conn).unwrap().into_iter().find(|o| o.objectif.id == id).unwrap();
        (o.progression, o.progression_auto)
    }

    #[test]
    fn crud_et_validations() {
        let d = dossier_temp("objectifs");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let mut s = saisie("  ", None);
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "titre_vide");
        s.titre = "Apprendre Rust".into();
        s.type_ = "trimestre".into();
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "type_invalide");
        s.type_ = "cap".into();
        s.niveau = "trimestriel".into();
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "niveau_invalide");
        s.niveau = String::new();
        s.date_fin = Some("2025-01-01".into());
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "date_fin_avant_debut");
        s.date_fin = None;
        s.progression_manuelle = Some(150);
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "progression_invalide");
        s.progression_manuelle = None;
        let o = creer_objectif(&conn, &s).unwrap();
        assert_eq!((o.titre.as_str(), o.type_.as_str(), o.niveau.as_str()), ("Apprendre Rust", "cap", "long_terme"));
        s.titre = "Apprendre Rust et Tauri".into();
        s.important = true;
        let o = modifier_objectif(&conn, o.id, &s).unwrap();
        assert!(o.important);
        supprimer_objectif(&conn, o.id).unwrap();
        assert_eq!(supprimer_objectif(&conn, o.id).unwrap_err(), "introuvable");
    }

    #[test]
    fn regles_des_caps_et_des_jalons() {
        let d = dossier_temp("caps-jalons");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let cap = creer_objectif(&conn, &saisie("Devenir développeur", None)).unwrap();
        let jalon = creer_objectif(&conn, &saisie("Livrer la V2", Some(cap.id))).unwrap();
        assert_eq!((jalon.type_.as_str(), jalon.parent_id, jalon.niveau.as_str()), ("jalon", Some(cap.id), "mensuel"));
        // Un jalon appartient à un cap, jamais à un jalon ; il a une date cible.
        assert_eq!(creer_objectif(&conn, &saisie("X", Some(jalon.id))).unwrap_err(), "parent_invalide");
        let mut sans_cap = saisie("X", None);
        sans_cap.type_ = "jalon".into();
        assert_eq!(creer_objectif(&conn, &sans_cap).unwrap_err(), "jalon_sans_cap");
        let mut sans_date = saisie("X", Some(cap.id));
        sans_date.date_fin = None;
        assert_eq!(creer_objectif(&conn, &sans_date).unwrap_err(), "jalon_sans_date");
        // Un cap n'a pas de parent.
        let mut cap_avec_parent = saisie("X", Some(cap.id));
        cap_avec_parent.type_ = "cap".into();
        assert_eq!(creer_objectif(&conn, &cap_avec_parent).unwrap_err(), "parent_invalide");
        // Un cap qui a des jalons ne devient pas un jalon.
        let autre = creer_objectif(&conn, &saisie("Courir un semi", None)).unwrap();
        assert_eq!(
            modifier_objectif(&conn, cap.id, &saisie("Devenir développeur", Some(autre.id))).unwrap_err(),
            "cap_avec_jalons"
        );
        // Un jalon peut changer de cap ; un cap sans jalon peut devenir un jalon.
        modifier_objectif(&conn, jalon.id, &saisie("Livrer la V2", Some(autre.id))).unwrap();
        let devenu = modifier_objectif(&conn, cap.id, &saisie("Devenir développeur", Some(autre.id))).unwrap();
        assert_eq!(devenu.type_, "jalon");
        // Supprimer un cap : ses jalons deviennent des caps, rien d'autre ne disparaît.
        supprimer_objectif(&conn, autre.id).unwrap();
        let restant = tous_les_objectifs(&conn).unwrap();
        assert_eq!(restant.len(), 2);
        assert!(restant.iter().all(|o| o.type_ == "cap" && o.parent_id.is_none()));
    }

    #[test]
    fn progression_par_etapes_taches_et_jalons() {
        let d = dossier_temp("progression");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let cap = creer_objectif(&conn, &saisie("Cap", None)).unwrap();
        assert_eq!(progression(&conn, cap.id), (0, None));

        // 2 étapes dont 1 faite → 50 %.
        let e1 = ajouter_etape(&conn, cap.id, "Étape 1").unwrap();
        ajouter_etape(&conn, cap.id, "Étape 2").unwrap();
        modifier_etape(&conn, e1.id, "Étape 1", true).unwrap();
        assert_eq!(progression(&conn, cap.id), (50, Some(50)));

        // + 2 tâches liées dont 1 terminée → 2 sur 4 = 50 % ; puis 3 sur 4 = 75 %.
        let tache = |titre: &str, oid: i64| SaisieTache {
            titre: titre.into(),
            description: String::new(),
            priorite: "normale".into(),
            echeance: None,
            categorie: String::new(),
            statut: "a_faire".into(),
            objectif_id: Some(oid),
            ..Default::default()
        };
        let t1 = creer_tache(&conn, &tache("T1", cap.id)).unwrap();
        let t2 = creer_tache(&conn, &tache("T2", cap.id)).unwrap();
        deplacer_tache(&conn, t1.id, "termine").unwrap();
        assert_eq!(progression(&conn, cap.id), (50, Some(50)));
        let t2 = deplacer_tache(&conn, t2.id, "termine").unwrap();
        assert_eq!(t2.objectif_id, Some(cap.id), "un déplacement garde le lien");
        assert_eq!(progression(&conn, cap.id), (75, Some(75)));

        // Un jalon non atteint compte 0, même à moitié avancé : 3 sur 5 = 60 %.
        let mut sj = saisie("Jalon", Some(cap.id));
        let jalon = creer_objectif(&conn, &sj).unwrap();
        let tj = creer_tache(&conn, &tache("TJ", jalon.id)).unwrap();
        creer_tache(&conn, &tache("TJ2", jalon.id)).unwrap();
        deplacer_tache(&conn, tj.id, "termine").unwrap();
        assert_eq!(progression(&conn, jalon.id), (50, Some(50)));
        assert_eq!(progression(&conn, cap.id), (60, Some(60)));
        // Atteint : 4 sur 5 = 80 %. Abandonné : il ne compte plus (3 sur 4).
        sj.statut = "atteint".into();
        modifier_objectif(&conn, jalon.id, &sj).unwrap();
        assert_eq!(progression(&conn, jalon.id).0, 100);
        assert_eq!(progression(&conn, cap.id), (80, Some(80)));
        sj.statut = "abandonne".into();
        modifier_objectif(&conn, jalon.id, &sj).unwrap();
        assert_eq!(progression(&conn, cap.id), (75, Some(75)));

        // Ajustement manuel : il remplace le calcul, qui reste visible.
        let mut sc = saisie("Cap", None);
        sc.progression_manuelle = Some(30);
        modifier_objectif(&conn, cap.id, &sc).unwrap();
        assert_eq!(progression(&conn, cap.id), (30, Some(75)));

        // Supprimer l'objectif garde les tâches, sans lien.
        supprimer_objectif(&conn, cap.id).unwrap();
        assert_eq!(lire_tache(&conn, t1.id).unwrap().objectif_id, None);
        assert_eq!(lire_tache(&conn, tj.id).unwrap().objectif_id, Some(jalon.id));
    }

    #[test]
    fn tache_liee_a_un_objectif_inexistant_refusee() {
        let d = dossier_temp("lien");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let s = SaisieTache {
            titre: "T".into(),
            description: String::new(),
            priorite: "normale".into(),
            echeance: None,
            categorie: String::new(),
            statut: "a_faire".into(),
            objectif_id: Some(999),
            ..Default::default()
        };
        assert_eq!(creer_tache(&conn, &s).unwrap_err(), "objectif_introuvable");
    }
}
