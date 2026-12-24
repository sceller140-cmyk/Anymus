//! Objectifs hiérarchiques (V2) : long terme > annuel > mensuel > hebdomadaire.
//!
//! - Un objectif peut avoir un objectif parent, toujours d'un niveau supérieur
//!   (ce qui rend toute boucle impossible).
//! - Il a des étapes (petites cases à cocher) et des tâches liées.
//! - Sa progression est calculée à partir des étapes, des tâches liées et des
//!   sous-objectifs, sauf si l'utilisateur fixe un pourcentage à la main.

use crate::db::SQL_MAINTENANT;
use crate::modele::{date_valide, optionnel, verifier_texte, verifier_titre};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const NIVEAUX: [&str; 4] = ["long_terme", "annuel", "mensuel", "hebdomadaire"];
pub const STATUTS_OBJECTIF: [&str; 4] = ["en_cours", "en_pause", "atteint", "abandonne"];

/// Rang du niveau : 0 pour le long terme, 3 pour l'hebdomadaire.
pub fn rang_niveau(niveau: &str) -> Option<usize> {
    NIVEAUX.iter().position(|n| *n == niveau)
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Objectif {
    pub id: i64,
    pub parent_id: Option<i64>,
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
    if rang_niveau(&s.niveau).is_none() {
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
        niveau: s.niveau.clone(),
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
                        progression_manuelle, important, cree_le, modifie_le";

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
/// Éléments comptés à parts égales : chaque étape (0 ou 1), chaque tâche liée (0 ou 1),
/// chaque sous-objectif non abandonné (sa propre progression). Un objectif « atteint » vaut 100 %.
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
    // On traite du niveau le plus fin (hebdomadaire) au plus large (long terme) :
    // les sous-objectifs sont donc toujours calculés avant leur parent.
    let mut ordre: Vec<&Objectif> = objectifs.iter().collect();
    ordre.sort_by_key(|o| std::cmp::Reverse(rang_niveau(&o.niveau).unwrap_or(0)));
    let mut res: HashMap<i64, (i64, Option<i64>)> = HashMap::new();
    for o in ordre {
        let mut valeurs = elements.get(&o.id).cloned().unwrap_or_default();
        for e in enfants.get(&o.id).into_iter().flatten() {
            if par_id.get(e).is_some_and(|x| x.statut == "abandonne") {
                continue;
            }
            if let Some((p, _)) = res.get(e) {
                valeurs.push(*p as f64 / 100.0);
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

/// Vérifie le parent choisi (et, en modification, les sous-objectifs existants).
fn verifier_hierarchie(conn: &Connection, id: Option<i64>, s: &SaisieObjectif) -> Result<(), String> {
    let rang = rang_niveau(&s.niveau).unwrap_or(0);
    if let Some(pid) = s.parent_id {
        if Some(pid) == id {
            return Err("parent_invalide".into());
        }
        let parent = lire_objectif(conn, pid).map_err(|_| "parent_invalide".to_string())?;
        if rang_niveau(&parent.niveau).unwrap_or(0) >= rang {
            return Err("parent_invalide".into());
        }
    }
    if let Some(id) = id {
        let mut st = conn
            .prepare("SELECT niveau FROM objectifs WHERE parent_id = ?1")
            .map_err(|e| e.to_string())?;
        let niveaux: Vec<String> = st
            .query_map(params![id], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        if niveaux.iter().any(|n| rang_niveau(n).unwrap_or(0) <= rang) {
            return Err("niveau_incompatible_sous_objectifs".into());
        }
    }
    Ok(())
}

pub fn creer_objectif(conn: &Connection, saisie: &SaisieObjectif) -> Result<Objectif, String> {
    let s = valider_objectif(saisie)?;
    verifier_hierarchie(conn, None, &s)?;
    conn.execute(
        &format!(
            "INSERT INTO objectifs (parent_id, niveau, titre, description, date_debut, date_fin, statut,
                                    progression_manuelle, important, cree_le, modifie_le)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, {SQL_MAINTENANT}, {SQL_MAINTENANT})"
        ),
        params![
            s.parent_id, s.niveau, s.titre, s.description, s.date_debut, s.date_fin, s.statut,
            s.progression_manuelle, s.important as i64
        ],
    )
    .map_err(|e| e.to_string())?;
    lire_objectif(conn, conn.last_insert_rowid())
}

pub fn modifier_objectif(conn: &Connection, id: i64, saisie: &SaisieObjectif) -> Result<Objectif, String> {
    let s = valider_objectif(saisie)?;
    lire_objectif(conn, id)?;
    verifier_hierarchie(conn, Some(id), &s)?;
    conn.execute(
        &format!(
            "UPDATE objectifs SET parent_id = ?1, niveau = ?2, titre = ?3, description = ?4,
                    date_debut = ?5, date_fin = ?6, statut = ?7, progression_manuelle = ?8,
                    important = ?9, modifie_le = {SQL_MAINTENANT}
             WHERE id = ?10"
        ),
        params![
            s.parent_id, s.niveau, s.titre, s.description, s.date_debut, s.date_fin, s.statut,
            s.progression_manuelle, s.important as i64, id
        ],
    )
    .map_err(|e| e.to_string())?;
    lire_objectif(conn, id)
}

/// Supprime l'objectif et ses étapes. Ses sous-objectifs et ses tâches sont conservés,
/// simplement détachés (clés étrangères `ON DELETE SET NULL`).
pub fn supprimer_objectif(conn: &Connection, id: i64) -> Result<(), String> {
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
mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};
    use crate::modele::{SaisieTache, creer_tache, deplacer_tache, lire_tache};

    pub fn saisie(titre: &str, niveau: &str, parent_id: Option<i64>) -> SaisieObjectif {
        SaisieObjectif {
            parent_id,
            niveau: niveau.into(),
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
        let mut s = saisie("  ", "annuel", None);
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "titre_vide");
        s.titre = "Apprendre Rust".into();
        s.niveau = "trimestriel".into();
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "niveau_invalide");
        s.niveau = "annuel".into();
        s.date_fin = Some("2025-01-01".into());
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "date_fin_avant_debut");
        s.date_fin = None;
        s.progression_manuelle = Some(150);
        assert_eq!(creer_objectif(&conn, &s).unwrap_err(), "progression_invalide");
        s.progression_manuelle = None;
        let o = creer_objectif(&conn, &s).unwrap();
        assert_eq!(o.titre, "Apprendre Rust");
        s.titre = "Apprendre Rust et Tauri".into();
        s.important = true;
        let o = modifier_objectif(&conn, o.id, &s).unwrap();
        assert!(o.important);
        supprimer_objectif(&conn, o.id).unwrap();
        assert_eq!(supprimer_objectif(&conn, o.id).unwrap_err(), "introuvable");
    }

    #[test]
    fn hierarchie_toujours_descendante() {
        let d = dossier_temp("hierarchie");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let lt = creer_objectif(&conn, &saisie("Devenir développeur", "long_terme", None)).unwrap();
        let an = creer_objectif(&conn, &saisie("Finir Anymus", "annuel", Some(lt.id))).unwrap();
        let mo = creer_objectif(&conn, &saisie("Livrer la V2", "mensuel", Some(an.id))).unwrap();
        // Un parent doit être d'un niveau supérieur.
        assert_eq!(
            creer_objectif(&conn, &saisie("X", "annuel", Some(mo.id))).unwrap_err(),
            "parent_invalide"
        );
        assert_eq!(
            creer_objectif(&conn, &saisie("X", "annuel", Some(an.id))).unwrap_err(),
            "parent_invalide"
        );
        // Passer l'annuel en hebdomadaire est refusé : il a un sous-objectif mensuel.
        assert_eq!(
            modifier_objectif(&conn, an.id, &saisie("Finir Anymus", "hebdomadaire", Some(lt.id))).unwrap_err(),
            "niveau_incompatible_sous_objectifs"
        );
        // Supprimer le parent détache l'enfant sans le supprimer.
        supprimer_objectif(&conn, an.id).unwrap();
        let restant = tous_les_objectifs(&conn).unwrap();
        let m = restant.iter().find(|o| o.id == mo.id).unwrap();
        assert_eq!(m.parent_id, None);
    }

    #[test]
    fn progression_par_etapes_taches_et_sous_objectifs() {
        let d = dossier_temp("progression");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let an = creer_objectif(&conn, &saisie("Annuel", "annuel", None)).unwrap();
        assert_eq!(progression(&conn, an.id), (0, None));

        // 2 étapes dont 1 faite → 50 %.
        let e1 = ajouter_etape(&conn, an.id, "Étape 1").unwrap();
        ajouter_etape(&conn, an.id, "Étape 2").unwrap();
        modifier_etape(&conn, e1.id, "Étape 1", true).unwrap();
        assert_eq!(progression(&conn, an.id), (50, Some(50)));

        // + 2 tâches liées dont 1 terminée → 2 sur 4 = 50 % ; puis 3 sur 4 = 75 %.
        let tache = |titre: &str| SaisieTache {
            titre: titre.into(),
            description: String::new(),
            priorite: "normale".into(),
            echeance: None,
            categorie: String::new(),
            statut: "a_faire".into(),
            objectif_id: Some(an.id),
            ..Default::default()
        };
        let t1 = creer_tache(&conn, &tache("T1")).unwrap();
        let t2 = creer_tache(&conn, &tache("T2")).unwrap();
        deplacer_tache(&conn, t1.id, "termine").unwrap();
        assert_eq!(progression(&conn, an.id), (50, Some(50)));
        let t2 = deplacer_tache(&conn, t2.id, "termine").unwrap();
        assert_eq!(t2.objectif_id, Some(an.id), "un déplacement garde le lien");
        assert_eq!(progression(&conn, an.id), (75, Some(75)));

        // Sous-objectif mensuel à 0 % : 3 sur 5 = 60 %. Atteint : 4 sur 5 = 80 %.
        let mut sm = saisie("Mensuel", "mensuel", Some(an.id));
        let mo = creer_objectif(&conn, &sm).unwrap();
        assert_eq!(progression(&conn, an.id), (60, Some(60)));
        sm.statut = "atteint".into();
        modifier_objectif(&conn, mo.id, &sm).unwrap();
        assert_eq!(progression(&conn, mo.id).0, 100);
        assert_eq!(progression(&conn, an.id), (80, Some(80)));

        // Ajustement manuel : il remplace le calcul, qui reste visible.
        let mut sa = saisie("Annuel", "annuel", None);
        sa.progression_manuelle = Some(30);
        modifier_objectif(&conn, an.id, &sa).unwrap();
        assert_eq!(progression(&conn, an.id), (30, Some(80)));

        // Supprimer l'objectif garde les tâches, sans lien.
        supprimer_objectif(&conn, an.id).unwrap();
        assert_eq!(lire_tache(&conn, t1.id).unwrap().objectif_id, None);
        assert!(toutes_les_etapes(&conn).unwrap().is_empty());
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
