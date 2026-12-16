//! Export et import JSON de toutes les données d'Anymus.
//!
//! L'import se fait en deux temps : `lire_sauvegarde` valide le fichier et renvoie un résumé
//! (rien n'est modifié), puis `importer` remplace les données dans une seule transaction,
//! après une sauvegarde automatique de la base.

use crate::db::{SQL_MAINTENANT, VERSION_SCHEMA};
use crate::modele::{
    Evenement, PARAMETRES_INTERNES, PARAMETRES_PUBLICS, Priorite, SaisieEvenement, SaisieTache,
    Tache, date_valide, lire_parametres, lister_evenements, lister_taches, toutes_les_priorites,
    valider_evenement, valider_parametre, valider_tache,
};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::path::Path;

pub const NOM_APPLICATION: &str = "Anymus";
pub const FORMAT_EXPORT: u32 = 1;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Donnees {
    pub taches: Vec<Tache>,
    pub evenements: Vec<Evenement>,
    pub priorites_jour: Vec<Priorite>,
    pub parametres: BTreeMap<String, String>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Sauvegarde {
    pub application: String,
    pub format: u32,
    pub schema: i32,
    pub exporte_le: String,
    pub donnees: Donnees,
}

#[derive(Serialize, Debug)]
pub struct ResumeImport {
    pub exporte_le: String,
    pub taches: usize,
    pub evenements: usize,
    pub priorites: usize,
}

pub fn exporter(conn: &Connection) -> Result<Sauvegarde, String> {
    let exporte_le: String = conn
        .query_row(&format!("SELECT {SQL_MAINTENANT}"), [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    Ok(Sauvegarde {
        application: NOM_APPLICATION.into(),
        format: FORMAT_EXPORT,
        schema: VERSION_SCHEMA,
        exporte_le,
        donnees: Donnees {
            taches: lister_taches(conn)?,
            evenements: lister_evenements(conn)?,
            priorites_jour: toutes_les_priorites(conn)?,
            parametres: lire_parametres(conn)?,
        },
    })
}

pub fn exporter_vers(conn: &Connection, chemin: &Path) -> Result<(), String> {
    let s = exporter(conn)?;
    let json = serde_json::to_string_pretty(&s).map_err(|e| e.to_string())?;
    std::fs::write(chemin, json).map_err(|e| format!("ecriture_impossible: {e}"))
}

/// Vérifie qu'une sauvegarde est cohérente avant tout remplacement.
pub fn valider(s: &Sauvegarde) -> Result<(), String> {
    if s.application != NOM_APPLICATION {
        return Err("fichier_pas_anymus".into());
    }
    if s.format != FORMAT_EXPORT || s.schema > VERSION_SCHEMA {
        return Err("format_non_pris_en_charge".into());
    }
    let d = &s.donnees;
    let mut ids = HashSet::new();
    for t in &d.taches {
        if !ids.insert(t.id) {
            return Err("identifiant_en_double".into());
        }
        valider_tache(&SaisieTache {
            titre: t.titre.clone(),
            description: t.description.clone(),
            priorite: t.priorite.clone(),
            echeance: t.echeance.clone(),
            categorie: t.categorie.clone(),
            statut: t.statut.clone(),
        })?;
    }
    ids.clear();
    for e in &d.evenements {
        if !ids.insert(e.id) {
            return Err("identifiant_en_double".into());
        }
        valider_evenement(&SaisieEvenement {
            titre: e.titre.clone(),
            description: e.description.clone(),
            date: e.date.clone(),
            heure_debut: e.heure_debut.clone(),
            heure_fin: e.heure_fin.clone(),
        })?;
    }
    let mut cles = HashSet::new();
    for p in &d.priorites_jour {
        if !date_valide(&p.date) || !(1..=3).contains(&p.rang) || !cles.insert((&p.date, p.rang)) {
            return Err("priorite_invalide".into());
        }
    }
    for (cle, valeur) in &d.parametres {
        if PARAMETRES_INTERNES.contains(&cle.as_str()) {
            continue;
        }
        if PARAMETRES_PUBLICS.contains(&cle.as_str()) {
            valider_parametre(cle, valeur)?;
        }
        // Les clés inconnues (versions futures) sont ignorées à l'import.
    }
    Ok(())
}

pub fn lire_sauvegarde(chemin: &Path) -> Result<Sauvegarde, String> {
    let texte = std::fs::read_to_string(chemin).map_err(|e| format!("lecture_impossible: {e}"))?;
    let s: Sauvegarde =
        serde_json::from_str(&texte).map_err(|e| format!("json_invalide: {e}"))?;
    valider(&s)?;
    Ok(s)
}

pub fn resumer(s: &Sauvegarde) -> ResumeImport {
    ResumeImport {
        exporte_le: s.exporte_le.clone(),
        taches: s.donnees.taches.len(),
        evenements: s.donnees.evenements.len(),
        priorites: s.donnees.priorites_jour.len(),
    }
}

/// Remplace toutes les données par celles de la sauvegarde (transaction unique :
/// en cas d'erreur, rien n'est modifié).
pub fn importer(conn: &mut Connection, s: &Sauvegarde) -> Result<(), String> {
    valider(s)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let e = |e: rusqlite::Error| e.to_string();
    tx.execute_batch(
        "DELETE FROM taches; DELETE FROM evenements; DELETE FROM priorites_jour; DELETE FROM parametres;",
    )
    .map_err(e)?;
    for t in &s.donnees.taches {
        tx.execute(
            "INSERT INTO taches (id, titre, description, priorite, echeance, categorie, statut, position,
                                 cree_le, modifie_le, termine_le, demo)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                t.id, t.titre.trim(), t.description, t.priorite, t.echeance, t.categorie, t.statut,
                t.position, t.cree_le, t.modifie_le, t.termine_le, t.demo as i64
            ],
        )
        .map_err(e)?;
    }
    for ev in &s.donnees.evenements {
        tx.execute(
            "INSERT INTO evenements (id, titre, description, date, heure_debut, heure_fin, cree_le, modifie_le, demo)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                ev.id, ev.titre.trim(), ev.description, ev.date, ev.heure_debut, ev.heure_fin,
                ev.cree_le, ev.modifie_le, ev.demo as i64
            ],
        )
        .map_err(e)?;
    }
    for p in &s.donnees.priorites_jour {
        tx.execute(
            "INSERT INTO priorites_jour (date, rang, texte, faite) VALUES (?1, ?2, ?3, ?4)",
            params![p.date, p.rang, p.texte, p.faite as i64],
        )
        .map_err(e)?;
    }
    for (cle, valeur) in &s.donnees.parametres {
        if PARAMETRES_PUBLICS.contains(&cle.as_str()) || PARAMETRES_INTERNES.contains(&cle.as_str()) {
            tx.execute(
                "INSERT INTO parametres (cle, valeur) VALUES (?1, ?2)",
                params![cle, valeur],
            )
            .map_err(e)?;
        }
    }
    // Les exemples ne doivent jamais être réinjectés après un import.
    tx.execute(
        "INSERT INTO parametres (cle, valeur) VALUES ('demo_injectee', '1')
         ON CONFLICT(cle) DO UPDATE SET valeur = '1'",
        [],
    )
    .map_err(e)?;
    tx.commit().map_err(e)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};
    use crate::modele::{SaisieTache, creer_tache, definir_parametre, definir_priorite};

    #[test]
    fn export_puis_import_restitue_les_memes_donnees() {
        let d = dossier_temp("export");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d.join("a"))).unwrap();
        creer_tache(
            &conn,
            &SaisieTache {
                titre: "Tâche « spéciale » 😀".into(),
                description: "ligne 1\nligne 2".into(),
                priorite: "elevee".into(),
                echeance: Some("2026-12-31".into()),
                categorie: "Études".into(),
                statut: "en_cours".into(),
            },
        )
        .unwrap();
        definir_priorite(
            &conn,
            &Priorite { date: "2026-12-16".into(), rang: 1, texte: "Lire".into(), faite: false },
        )
        .unwrap();
        definir_parametre(&conn, "accent", "violet").unwrap();
        let fichier = d.join("export.json");
        exporter_vers(&conn, &fichier).unwrap();
        let original = exporter(&conn).unwrap();

        // Import dans une autre base (nouvelle installation).
        let (mut autre, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d.join("b"))).unwrap();
        let s = lire_sauvegarde(&fichier).unwrap();
        assert_eq!(resumer(&s).taches, 7);
        importer(&mut autre, &s).unwrap();
        let copie = exporter(&autre).unwrap();
        assert_eq!(copie.donnees.taches, original.donnees.taches);
        assert_eq!(copie.donnees.evenements, original.donnees.evenements);
        assert_eq!(copie.donnees.priorites_jour, original.donnees.priorites_jour);
        assert_eq!(copie.donnees.parametres, original.donnees.parametres);
    }

    #[test]
    fn fichier_invalide_refuse_sans_rien_modifier() {
        let d = dossier_temp("invalide");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let f = d.join("x.json");
        std::fs::write(&f, "{ pas du json").unwrap();
        assert!(lire_sauvegarde(&f).unwrap_err().starts_with("json_invalide"));
        let mut s = exporter(&conn).unwrap();
        s.application = "Autre".into();
        assert_eq!(valider(&s).unwrap_err(), "fichier_pas_anymus");
        let mut s = exporter(&conn).unwrap();
        s.donnees.taches[0].statut = "bizarre".into();
        assert_eq!(valider(&s).unwrap_err(), "statut_invalide");
        assert_eq!(lister_taches(&conn).unwrap().len(), 6);
    }
}
