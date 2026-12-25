//! Export et import JSON de toutes les données d'Anymus.
//!
//! L'import se fait en deux temps : `lire_sauvegarde` valide le fichier et renvoie un résumé
//! (rien n'est modifié), puis `importer` remplace les données dans une seule transaction,
//! après une sauvegarde automatique de la base.

use crate::db::{SQL_MAINTENANT, VERSION_SCHEMA};
use crate::focus::{SessionFocus, toutes_les_sessions, verifier_session};
use crate::journees::{Journee, toutes_les_journees, verifier_journee};
use crate::habitudes::{Habitude, Validation, toutes_les_habitudes, toutes_les_validations, valider_habitude, SaisieHabitude};
use crate::objectifs::{Etape, Objectif, SaisieObjectif, rang_niveau, tous_les_objectifs, toutes_les_etapes, valider_objectif};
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
    // V2. Absents d'un export de la V1 : valeurs par défaut à l'import.
    #[serde(default)]
    pub objectifs: Vec<Objectif>,
    #[serde(default)]
    pub etapes_objectif: Vec<Etape>,
    /// `None` = fichier de la V1 : les six habitudes de départ sont alors recréées.
    #[serde(default)]
    pub habitudes: Option<Vec<Habitude>>,
    #[serde(default)]
    pub validations_habitude: Vec<Validation>,
    /// V2.5 (étape 5). Absent des exports plus anciens.
    #[serde(default)]
    pub journees: Vec<Journee>,
    /// V2.5 (étape 9). Absent des exports plus anciens.
    #[serde(default)]
    pub sessions_focus: Vec<SessionFocus>,
    /// V2.5 (étape 10). Absent des exports plus anciens.
    #[serde(default)]
    pub revues_semaine: Vec<crate::bilan::Revue>,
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
    pub objectifs: usize,
    pub habitudes: usize,
    pub validations: usize,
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
            objectifs: tous_les_objectifs(conn)?,
            etapes_objectif: toutes_les_etapes(conn)?,
            habitudes: Some(toutes_les_habitudes(conn)?),
            validations_habitude: toutes_les_validations(conn)?,
            journees: toutes_les_journees(conn)?,
            sessions_focus: toutes_les_sessions(conn)?,
            revues_semaine: crate::bilan::toutes_les_revues(conn)?,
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
    // Objectifs : identifiants uniques et parent valable. Avant la V2.5 (schéma 4 et moins) :
    // parent d'un niveau supérieur (le fichier est ensuite converti en caps et jalons à l'import).
    // Ensuite : un cap sans parent, un jalon rattaché à un cap.
    let niveaux: BTreeMap<i64, usize> = d
        .objectifs
        .iter()
        .map(|o| (o.id, rang_niveau(&o.niveau).unwrap_or(usize::MAX)))
        .collect();
    let types: BTreeMap<i64, &str> = d.objectifs.iter().map(|o| (o.id, o.type_.as_str())).collect();
    let avec_caps = s.schema >= 5;
    for o in &d.objectifs {
        if !ids.insert(o.id) {
            return Err("identifiant_en_double".into());
        }
        valider_objectif(&SaisieObjectif {
            parent_id: o.parent_id,
            type_: o.type_.clone(),
            niveau: o.niveau.clone(),
            titre: o.titre.clone(),
            description: o.description.clone(),
            date_debut: o.date_debut.clone(),
            date_fin: o.date_fin.clone(),
            statut: o.statut.clone(),
            progression_manuelle: o.progression_manuelle,
            important: o.important,
        })?;
        if avec_caps {
            let bon = match (o.type_.as_str(), o.parent_id) {
                ("cap", None) => true,
                ("jalon", Some(p)) => types.get(&p) == Some(&"cap"),
                _ => false,
            };
            if !bon {
                return Err("parent_invalide".into());
            }
        } else if let Some(p) = o.parent_id {
            match niveaux.get(&p) {
                Some(rp) if *rp < niveaux[&o.id] => {}
                _ => return Err("parent_invalide".into()),
            }
        }
    }
    ids.clear();
    for e in &d.etapes_objectif {
        if !ids.insert(e.id) {
            return Err("identifiant_en_double".into());
        }
        if !niveaux.contains_key(&e.objectif_id) || e.titre.trim().is_empty() {
            return Err("etape_invalide".into());
        }
    }
    ids.clear();
    for h in d.habitudes.iter().flatten() {
        if !ids.insert(h.id) {
            return Err("identifiant_en_double".into());
        }
        valider_habitude(&SaisieHabitude {
            nom: h.nom.clone(),
            objectif: h.objectif.clone(),
            jours_par_semaine: h.jours_par_semaine,
            cap_id: h.cap_id,
        })?;
        if h.cap_id.is_some_and(|c| types.get(&c) != Some(&"cap")) {
            return Err("cap_introuvable".into());
        }
        if !date_valide(&h.depuis) {
            return Err("date_invalide".into());
        }
    }
    let mut cles_validation = HashSet::new();
    for v in &d.validations_habitude {
        if !ids.contains(&v.habitude_id) || !date_valide(&v.date) || !cles_validation.insert((v.habitude_id, &v.date)) {
            return Err("validation_invalide".into());
        }
    }
    ids.clear();
    for t in &d.taches {
        if !ids.insert(t.id) {
            return Err("identifiant_en_double".into());
        }
        valider_tache(&SaisieTache::from(t))?;
        if t.objectif_id.is_some_and(|o| !niveaux.contains_key(&o)) {
            return Err("objectif_introuvable".into());
        }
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
    let ids_taches: HashSet<i64> = d.taches.iter().map(|t| t.id).collect();
    ids.clear();
    let mut en_cours = 0;
    for f in &d.sessions_focus {
        if !ids.insert(f.id) {
            return Err("identifiant_en_double".into());
        }
        verifier_session(f)?;
        if f.tache_id.is_some_and(|t| !ids_taches.contains(&t)) {
            return Err("introuvable".into());
        }
        en_cours += f.fin.is_none() as usize;
    }
    if en_cours > 1 {
        return Err("focus_deja_en_cours".into());
    }
    // Revues : un choix peut viser une tâche supprimée depuis ; il est alors simplement ignoré.
    let mut lundis = HashSet::new();
    for r in &d.revues_semaine {
        crate::bilan::verifier_revue(r)?;
        if !lundis.insert(&r.lundi) {
            return Err("identifiant_en_double".into());
        }
    }
    let mut dates = HashSet::new();
    for j in &d.journees {
        verifier_journee(j)?;
        if !dates.insert(&j.date) {
            return Err("identifiant_en_double".into());
        }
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
        objectifs: s.donnees.objectifs.len(),
        habitudes: s.donnees.habitudes.as_ref().map_or(0, |h| h.len()),
        validations: s.donnees.validations_habitude.len(),
    }
}

/// Remplace toutes les données par celles de la sauvegarde (transaction unique :
/// en cas d'erreur, rien n'est modifié).
pub fn importer(conn: &mut Connection, s: &Sauvegarde) -> Result<(), String> {
    valider(s)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let e = |e: rusqlite::Error| e.to_string();
    // Les liens (parent, objectif d'une tâche…) ne sont vérifiés qu'à la fin de la transaction,
    // ce qui permet d'insérer les éléments dans n'importe quel ordre.
    tx.execute_batch(
        "PRAGMA defer_foreign_keys = ON;
         DELETE FROM validations_habitude; DELETE FROM habitudes;
         DELETE FROM taches; DELETE FROM etapes_objectif; DELETE FROM objectifs;
         DELETE FROM evenements; DELETE FROM priorites_jour; DELETE FROM parametres;
         DELETE FROM journees; DELETE FROM sessions_focus; DELETE FROM revues_semaine;",
    )
    .map_err(e)?;
    for o in &s.donnees.objectifs {
        tx.execute(
            "INSERT INTO objectifs (id, parent_id, niveau, titre, description, date_debut, date_fin, statut,
                                    progression_manuelle, important, cree_le, modifie_le, type, atteint_le)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                o.id, o.parent_id, o.niveau, o.titre.trim(), o.description, o.date_debut, o.date_fin,
                o.statut, o.progression_manuelle, o.important as i64, o.cree_le, o.modifie_le, o.type_,
                o.atteint_le
            ],
        )
        .map_err(e)?;
    }
    for et in &s.donnees.etapes_objectif {
        tx.execute(
            "INSERT INTO etapes_objectif (id, objectif_id, titre, faite, position) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![et.id, et.objectif_id, et.titre.trim(), et.faite as i64, et.position],
        )
        .map_err(e)?;
    }
    match &s.donnees.habitudes {
        Some(liste) => {
            for h in liste {
                tx.execute(
                    "INSERT INTO habitudes (id, nom, objectif, jours_par_semaine, position, depuis, cree_le, modifie_le, cap_id)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![
                        h.id, h.nom.trim(), h.objectif.trim(), h.jours_par_semaine, h.position, h.depuis,
                        h.cree_le, h.modifie_le, h.cap_id
                    ],
                )
                .map_err(e)?;
            }
        }
        // Fichier de la V1 : on repart des six habitudes de départ.
        None => crate::habitudes::inserer_habitudes_initiales(&tx)?,
    }
    for v in &s.donnees.validations_habitude {
        tx.execute(
            "INSERT INTO validations_habitude (habitude_id, date) VALUES (?1, ?2)",
            params![v.habitude_id, v.date],
        )
        .map_err(e)?;
    }
    for t in &s.donnees.taches {
        tx.execute(
            "INSERT INTO taches (id, titre, description, priorite, echeance, categorie, statut, position,
                                 cree_le, modifie_le, termine_le, demo, objectif_id,
                                 jour_planifie, heure_debut, heure_fin, duree_estimee_min, rang_du_jour, nb_reports)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
            params![
                t.id, t.titre.trim(), t.description, t.priorite, t.echeance, t.categorie, t.statut,
                t.position, t.cree_le, t.modifie_le, t.termine_le, t.demo as i64, t.objectif_id,
                t.jour_planifie, t.heure_debut, t.heure_fin, t.duree_estimee_min, t.rang_du_jour,
                t.nb_reports.max(0)
            ],
        )
        .map_err(e)?;
    }
    for f in &s.donnees.sessions_focus {
        tx.execute(
            "INSERT INTO sessions_focus (id, tache_id, debut, fin_prevue, fin, duree_prevue_min, pause_prevue_min,
                                         duree_reelle_min, temps_pause_s, en_pause_depuis, interruptions, note, resultat)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                f.id, f.tache_id, f.debut, f.fin_prevue, f.fin, f.duree_prevue_min, f.pause_prevue_min,
                f.duree_reelle_min, f.temps_pause_s, f.en_pause_depuis, f.interruptions, f.note, f.resultat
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
    for j in &s.donnees.journees {
        tx.execute(
            "INSERT INTO journees (date, intention, matin_fait_le, soir_fait_le) VALUES (?1, ?2, ?3, ?4)",
            params![j.date, j.intention.trim(), j.matin_fait_le, j.soir_fait_le],
        )
        .map_err(e)?;
    }
    for r in &s.donnees.revues_semaine {
        tx.execute(
            "INSERT INTO revues_semaine (lundi, faite_le, choix) VALUES (?1, ?2, ?3)",
            params![r.lundi, r.faite_le, r.choix.join(",")],
        )
        .map_err(e)?;
    }
    // Sauvegarde plus ancienne que l'étape 5 : ses priorités d'aujourd'hui et des jours futurs
    // deviennent des tâches, comme lors de la migration 4.
    tx.execute_batch(crate::db::SQL_CONVERSION_PRIORITES).map_err(e)?;
    for (cle, valeur) in &s.donnees.parametres {
        if PARAMETRES_PUBLICS.contains(&cle.as_str()) || PARAMETRES_INTERNES.contains(&cle.as_str()) {
            tx.execute(
                "INSERT INTO parametres (cle, valeur) VALUES (?1, ?2)",
                params![cle, crate::modele::normaliser_parametre(cle, valeur)],
            )
            .map_err(e)?;
        }
    }
    // Sauvegarde plus ancienne que l'étape 7 : objectifs à quatre niveaux convertis en caps et
    // jalons, et objectif à long terme écrit par l'utilisateur transformé en cap, comme lors de
    // la migration 5. (Sur un fichier récent, la conversion ne change rien.)
    tx.execute_batch(crate::db::SQL_CONVERSION_OBJECTIFS).map_err(e)?;
    // Jalons atteints d'une sauvegarde plus ancienne que l'étape 10 : date d'atteinte estimée.
    tx.execute_batch(crate::db::SQL_DATE_ATTEINTE).map_err(e)?;
    // Plus de statut « en cours » depuis l'étape 8, comme lors de la migration 6.
    tx.execute_batch(crate::db::SQL_EN_COURS_VERS_A_FAIRE).map_err(e)?;
    if s.schema < 5 {
        tx.execute_batch(crate::db::SQL_CAP_DEPUIS_OBJECTIF_LONG_TERME).map_err(e)?;
    }
    // Les exemples ne doivent jamais être réinjectés après un import.
    tx.execute(
        "INSERT INTO parametres (cle, valeur) VALUES ('demo_injectee', '1'), ('habitudes_initiales_creees', '1')
         ON CONFLICT(cle) DO UPDATE SET valeur = '1'",
        [],
    )
    .map_err(e)?;
    tx.commit().map_err(e)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, tests_outils::ouvrir_avec_exemples, tests_outils::dossier_temp};
    use crate::habitudes::cocher;
    use crate::modele::{SaisieTache, creer_tache, definir_parametre, definir_priorite};
    use crate::objectifs::{ajouter_etape, creer_objectif};

    /// Un cap (sans parent) ou un jalon de ce cap.
    fn objectif(titre: &str, parent_id: Option<i64>) -> SaisieObjectif {
        SaisieObjectif {
            parent_id,
            type_: if parent_id.is_some() { "jalon".into() } else { "cap".into() },
            niveau: String::new(),
            titre: titre.into(),
            description: String::new(),
            date_debut: None,
            date_fin: parent_id.map(|_| "2027-03-31".into()),
            statut: "en_cours".into(),
            progression_manuelle: None,
            important: true,
        }
    }

    #[test]
    fn export_puis_import_restitue_les_memes_donnees() {
        let d = dossier_temp("export");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d.join("a"))).unwrap();
        creer_tache(
            &conn,
            &SaisieTache {
                titre: "Tâche « spéciale » 😀".into(),
                description: "ligne 1\nligne 2".into(),
                priorite: "elevee".into(),
                echeance: Some("2026-12-31".into()),
                categorie: "Études".into(),
                statut: "a_faire".into(),
                objectif_id: None,
                jour_planifie: Some("2026-12-30".into()),
                heure_debut: Some("09:00".into()),
                heure_fin: Some("10:15".into()),
                duree_estimee_min: Some(75),
                rang_du_jour: Some(2),
            },
        )
        .unwrap();
        definir_priorite(
            &conn,
            &Priorite { date: "2026-12-16".into(), rang: 1, texte: "Lire".into(), faite: false },
        )
        .unwrap();
        definir_parametre(&conn, "accent", "violet").unwrap();
        // Un cap et son jalon, une étape, une tâche liée, des habitudes cochées, un rituel relié au cap.
        let lt = creer_objectif(&conn, &objectif("Cap", None)).unwrap();
        let mo = creer_objectif(&conn, &objectif("Jalon", Some(lt.id))).unwrap();
        ajouter_etape(&conn, mo.id, "Première étape").unwrap();
        creer_tache(
            &conn,
            &SaisieTache {
                titre: "Liée".into(),
                description: String::new(),
                priorite: "normale".into(),
                echeance: None,
                categorie: String::new(),
                statut: "a_faire".into(),
                objectif_id: Some(mo.id),
                jour_planifie: None,
                heure_debut: None,
                heure_fin: None,
                duree_estimee_min: None,
                rang_du_jour: None,
            },
        )
        .unwrap();
        let h = &toutes_les_habitudes(&conn).unwrap()[0];
        crate::habitudes::modifier_habitude(
            &conn,
            h.id,
            &crate::habitudes::SaisieHabitude { nom: h.nom.clone(), objectif: h.objectif.clone(), jours_par_semaine: h.jours_par_semaine, cap_id: Some(lt.id) },
        )
        .unwrap();
        for j in ["2026-12-14", "2026-12-15", "2026-12-16"] {
            cocher(&conn, h.id, j, true, "2026-12-16").unwrap();
        }
        crate::journees::definir_intention(&conn, "2026-12-16", "Avancer").unwrap();
        crate::journees::marquer_rituel(&conn, "2026-12-16", "matin").unwrap();
        let tache_focus = lister_taches(&conn).unwrap()[0].id;
        let f = crate::focus::demarrer(&conn, Some(tache_focus), 25, 5, 1_798_102_800).unwrap();
        crate::focus::interruption(&conn, f.id, "Appel", 1_798_103_000).unwrap();
        crate::focus::terminer(&conn, f.id, "terminee", 1_798_104_300).unwrap();
        // Une session en cours (en pause) est gardée telle quelle : elle reprendra après l'import.
        let f = crate::focus::demarrer(&conn, None, 50, 10, 1_798_110_000).unwrap();
        crate::focus::mettre_en_pause(&conn, f.id, 1_798_110_600).unwrap();
        let fichier = d.join("export.json");
        exporter_vers(&conn, &fichier).unwrap();
        let original = exporter(&conn).unwrap();

        // Import dans une autre base (nouvelle installation).
        let (mut autre, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d.join("b"))).unwrap();
        let s = lire_sauvegarde(&fichier).unwrap();
        let r = resumer(&s);
        assert_eq!((r.taches, r.objectifs, r.habitudes, r.validations), (8, 2, 6, 3));
        importer(&mut autre, &s).unwrap();
        let copie = exporter(&autre).unwrap();
        assert_eq!(copie.donnees.taches, original.donnees.taches);
        assert_eq!(copie.donnees.evenements, original.donnees.evenements);
        assert_eq!(copie.donnees.priorites_jour, original.donnees.priorites_jour);
        assert_eq!(copie.donnees.parametres, original.donnees.parametres);
        assert_eq!(copie.donnees.objectifs, original.donnees.objectifs);
        assert_eq!(copie.donnees.etapes_objectif, original.donnees.etapes_objectif);
        assert_eq!(copie.donnees.habitudes, original.donnees.habitudes);
        assert_eq!(copie.donnees.validations_habitude, original.donnees.validations_habitude);
        assert_eq!(copie.donnees.journees, original.donnees.journees);
        assert_eq!(copie.donnees.journees.len(), 1);
        assert_eq!(copie.donnees.sessions_focus, original.donnees.sessions_focus);
        assert_eq!(copie.donnees.sessions_focus.len(), 2);
        assert!(crate::focus::session_en_cours(&autre).unwrap().unwrap().en_pause_depuis.is_some());
        assert_eq!(copie.donnees.habitudes.as_ref().unwrap()[0].cap_id, Some(lt.id));
        assert_eq!(copie.donnees.objectifs[1].type_, "jalon");
    }

    /// Une sauvegarde V2 à quatre niveaux (schéma 4, sans « type » ni cap des rituels) s'importe
    /// et est convertie comme par la migration 5, objectif à long terme compris.
    #[test]
    fn un_export_a_quatre_niveaux_s_importe_en_caps_et_jalons() {
        let d = dossier_temp("export-niveaux");
        let (mut conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let mut json = serde_json::to_value(exporter(&conn).unwrap()).unwrap();
        json["schema"] = 4.into();
        let o = |id: i64, parent: Option<i64>, niveau: &str, titre: &str| {
            serde_json::json!({ "id": id, "parent_id": parent, "niveau": niveau, "titre": titre, "description": "",
                "date_debut": null, "date_fin": null, "statut": "en_cours", "progression_manuelle": null,
                "important": false, "cree_le": "a", "modifie_le": "a" })
        };
        json["donnees"]["objectifs"] = serde_json::json!([
            o(1, None, "long_terme", "Devenir développeur"),
            o(2, Some(1), "annuel", "Finir la licence"),
            o(3, Some(2), "mensuel", "Partiels"),
            o(4, Some(3), "hebdomadaire", "Réviser"),
        ]);
        json["donnees"]["etapes_objectif"] = serde_json::json!([{ "id": 1, "objectif_id": 4, "titre": "Fiche", "faite": true, "position": 0 }]);
        json["donnees"]["taches"][0]["objectif_id"] = 3.into();
        json["donnees"]["parametres"]["objectif_long_terme"] = "Lancer mes applications".into();
        json["donnees"]["parametres"]["objectif_long_terme_demo"] = "0".into();
        for h in json["donnees"]["habitudes"].as_array_mut().unwrap() {
            h.as_object_mut().unwrap().remove("cap_id");
        }
        let f = d.join("niveaux.json");
        std::fs::write(&f, json.to_string()).unwrap();
        let s = lire_sauvegarde(&f).unwrap();
        importer(&mut conn, &s).unwrap();
        let liste: Vec<(i64, String, Option<i64>)> =
            crate::objectifs::tous_les_objectifs(&conn).unwrap().into_iter().map(|o| (o.id, o.type_, o.parent_id)).collect();
        assert_eq!(
            liste[..4],
            [(1, "cap".into(), None), (2, "jalon".into(), Some(1)), (3, "jalon".into(), Some(1)), (4, "jalon".into(), Some(1))]
        );
        assert_eq!(liste.len(), 5, "cap créé depuis l'objectif à long terme");
        let tous = crate::objectifs::tous_les_objectifs(&conn).unwrap();
        assert_eq!(tous[4].titre, "Lancer mes applications");
        assert_eq!(toutes_les_etapes(&conn).unwrap()[0].objectif_id, 4);
        assert_eq!(lister_taches(&conn).unwrap().iter().filter(|t| t.objectif_id == Some(3)).count(), 1);
        // Réimporter un export récent ne recrée pas le cap.
        let recent = exporter(&conn).unwrap();
        importer(&mut conn, &recent).unwrap();
        assert_eq!(crate::objectifs::tous_les_objectifs(&conn).unwrap().len(), 5);
    }

    /// Une sauvegarde V2 (schéma 3, sans planification ni journées) s'importe ; ses priorités
    /// du jour et futures deviennent des tâches, les passées restent.
    #[test]
    fn un_export_de_la_v2_s_importe_et_convertit_ses_priorites() {
        let d = dossier_temp("export-v2");
        let (mut conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let jour = |n: i32| -> String {
            conn.query_row(&format!("SELECT date('now','+1 hour','{n:+} days')"), [], |r| r.get(0)).unwrap()
        };
        let (hier, aujourdhui) = (jour(-1), jour(0));
        let mut json = serde_json::to_value(exporter(&conn).unwrap()).unwrap();
        json["schema"] = 3.into();
        json["donnees"].as_object_mut().unwrap().remove("journees");
        for t in json["donnees"]["taches"].as_array_mut().unwrap() {
            let t = t.as_object_mut().unwrap();
            for c in ["jour_planifie", "heure_debut", "heure_fin", "duree_estimee_min", "rang_du_jour"] {
                t.remove(c);
            }
        }
        json["donnees"]["priorites_jour"] = serde_json::json!([
            { "date": hier, "rang": 1, "texte": "Ancienne", "faite": true },
            { "date": aujourdhui, "rang": 2, "texte": "Du jour", "faite": false }
        ]);
        let f = d.join("v2.json");
        std::fs::write(&f, json.to_string()).unwrap();
        let s = lire_sauvegarde(&f).unwrap();
        importer(&mut conn, &s).unwrap();
        let taches = lister_taches(&conn).unwrap();
        assert_eq!(taches.len(), 7);
        let du_jour = taches.iter().find(|t| t.titre == "Du jour").unwrap();
        assert_eq!((du_jour.jour_planifie.as_deref(), du_jour.rang_du_jour), (Some(aujourdhui.as_str()), Some(2)));
        let restantes = toutes_les_priorites(&conn).unwrap();
        assert_eq!(restantes.len(), 1);
        assert_eq!(restantes[0].texte, "Ancienne");
    }

    #[test]
    fn un_export_de_la_v1_s_importe_encore() {
        let d = dossier_temp("export-v1");
        let (mut conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let mut json = serde_json::to_value(exporter(&conn).unwrap()).unwrap();
        // Simule un fichier produit par la V1 : schéma 1, sans les nouvelles données.
        json["schema"] = 1.into();
        // Un accent de la V1 qui n'existe plus depuis la V2.5.
        json["donnees"]["parametres"]["accent"] = "vert".into();
        let donnees = json["donnees"].as_object_mut().unwrap();
        for cle in ["objectifs", "etapes_objectif", "habitudes", "validations_habitude", "journees"] {
            donnees.remove(cle);
        }
        for t in json["donnees"]["taches"].as_array_mut().unwrap() {
            let t = t.as_object_mut().unwrap();
            for c in ["objectif_id", "jour_planifie", "heure_debut", "heure_fin", "duree_estimee_min", "rang_du_jour"] {
                t.remove(c);
            }
        }
        let f = d.join("v1.json");
        std::fs::write(&f, json.to_string()).unwrap();
        let s = lire_sauvegarde(&f).unwrap();
        assert_eq!(resumer(&s).habitudes, 0);
        importer(&mut conn, &s).unwrap();
        assert_eq!(lister_taches(&conn).unwrap().len(), 6);
        assert_eq!(toutes_les_habitudes(&conn).unwrap().len(), 6, "habitudes de départ recréées");
        assert_eq!(crate::db::lire_parametre(&conn, "accent").as_deref(), Some("jade"));
    }

    #[test]
    fn liens_incoherents_refuses() {
        let d = dossier_temp("liens");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let lt = creer_objectif(&conn, &objectif("Cap", None)).unwrap();
        creer_objectif(&conn, &objectif("Jalon", Some(lt.id))).unwrap();
        let base = exporter(&conn).unwrap();
        let mut s = base.clone();
        s.donnees.taches[0].objectif_id = Some(42);
        assert_eq!(valider(&s).unwrap_err(), "objectif_introuvable");
        let mut s = base.clone();
        s.donnees.objectifs[0].parent_id = Some(s.donnees.objectifs[1].id);
        assert_eq!(valider(&s).unwrap_err(), "parent_invalide");
        let mut s = base.clone();
        s.donnees.validations_habitude.push(Validation { habitude_id: 999, date: "2026-12-16".into() });
        assert_eq!(valider(&s).unwrap_err(), "validation_invalide");
        // Un rituel ne sert qu'un cap, pas un jalon.
        let mut s = base.clone();
        s.donnees.habitudes.as_mut().unwrap()[0].cap_id = Some(s.donnees.objectifs[1].id);
        assert_eq!(valider(&s).unwrap_err(), "cap_introuvable");
        assert!(valider(&base).is_ok());
    }

    #[test]
    fn fichier_invalide_refuse_sans_rien_modifier() {
        let d = dossier_temp("invalide");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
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
