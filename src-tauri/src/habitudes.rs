//! Habitudes (V2) : validation quotidienne, séries, taux de réussite.
//!
//! - Chaque habitude a une fréquence : de 1 à 7 jours par semaine (7 = tous les jours).
//! - Une validation est une date locale AAAA-MM-JJ (heure du Cameroun).
//! - Série : jours consécutifs pour une habitude quotidienne ; semaines consécutives
//!   où le nombre de jours visé est atteint pour les autres.
//! - Taux de réussite : jours validés / jours attendus depuis le début de la période
//!   (semaine du lundi au dimanche, ou mois), au prorata des jours déjà écoulés.

use crate::db::{SQL_MAINTENANT, ecrire_parametre, lire_parametre};
use crate::jours::{bornes_mois, lundi, vers_num};
use crate::modele::{date_valide, verifier_titre};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Habitude {
    pub id: i64,
    pub nom: String,
    /// Cible libre, ex. « 20 minutes ».
    pub objectif: String,
    pub jours_par_semaine: i64,
    pub position: i64,
    /// Premier jour suivi (date locale de création).
    pub depuis: String,
    pub cree_le: String,
    pub modifie_le: String,
    /// Le cap que ce rituel sert (V2.5, étape 7), facultatif.
    #[serde(default)]
    pub cap_id: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Validation {
    pub habitude_id: i64,
    pub date: String,
}

#[derive(Serialize, Debug, Clone, PartialEq, Default)]
pub struct Stats {
    /// « jours » ou « semaines ».
    pub unite: String,
    pub serie_actuelle: i64,
    pub meilleure_serie: i64,
    pub faits_semaine: i64,
    pub attendus_semaine: i64,
    pub taux_semaine: Option<i64>,
    pub faits_mois: i64,
    pub attendus_mois: i64,
    pub taux_mois: Option<i64>,
    pub total: i64,
}

/// Habitude telle qu'affichée : avec toutes ses dates validées et ses statistiques.
#[derive(Serialize, Debug)]
pub struct HabitudeSuivie {
    #[serde(flatten)]
    pub habitude: Habitude,
    pub validations: Vec<String>,
    pub stats: Stats,
}

#[derive(Deserialize, Clone, Debug)]
pub struct SaisieHabitude {
    pub nom: String,
    #[serde(default)]
    pub objectif: String,
    pub jours_par_semaine: i64,
    #[serde(default)]
    pub cap_id: Option<i64>,
}

pub fn valider_habitude(s: &SaisieHabitude) -> Result<SaisieHabitude, String> {
    let nom = verifier_titre(&s.nom)?;
    let objectif = s.objectif.trim().to_string();
    if objectif.chars().count() > 200 {
        return Err("titre_trop_long".into());
    }
    if !(1..=7).contains(&s.jours_par_semaine) {
        return Err("frequence_invalide".into());
    }
    Ok(SaisieHabitude { nom, objectif, jours_par_semaine: s.jours_par_semaine, cap_id: s.cap_id })
}

/// Le cap servi doit exister et être un cap (pas un jalon).
fn verifier_cap(conn: &Connection, cap_id: Option<i64>) -> Result<(), String> {
    let Some(id) = cap_id else { return Ok(()) };
    let est_cap = conn
        .query_row("SELECT type = 'cap' FROM objectifs WHERE id = ?1", params![id], |r| r.get::<_, bool>(0))
        .optional()
        .map_err(|e| e.to_string())?;
    if est_cap == Some(true) { Ok(()) } else { Err("cap_introuvable".into()) }
}

// ---------- Calculs ----------

/// Nombre de jours attendus sur `jours` jours écoulés pour une fréquence donnée.
pub fn attendus(jours_par_semaine: i64, jours: i64) -> i64 {
    if jours <= 0 {
        return 0;
    }
    if jours_par_semaine >= 7 {
        return jours;
    }
    (((jours_par_semaine * jours) as f64 / 7.0).round() as i64).max(1)
}

/// Statistiques d'une habitude. `dates` : jours validés (en nombre de jours),
/// `depuis` : premier jour suivi, `aujourdhui` : jour courant.
pub fn calculer_stats(dates: &BTreeSet<i64>, jours_par_semaine: i64, depuis: i64, aujourdhui: i64) -> Stats {
    let dates: BTreeSet<i64> = dates.iter().copied().filter(|d| *d <= aujourdhui).collect();
    let quotidienne = jours_par_semaine >= 7;
    let (serie_actuelle, meilleure_serie) = if quotidienne {
        // Jours consécutifs. Si aujourd'hui n'est pas encore coché, la série d'hier compte encore.
        let mut j = if dates.contains(&aujourdhui) { aujourdhui } else { aujourdhui - 1 };
        let mut actuelle = 0;
        while dates.contains(&j) {
            actuelle += 1;
            j -= 1;
        }
        let (mut meilleure, mut courante, mut precedent) = (0, 0, i64::MIN);
        for d in &dates {
            courante = if *d == precedent + 1 { courante + 1 } else { 1 };
            meilleure = meilleure.max(courante);
            precedent = *d;
        }
        (actuelle, meilleure)
    } else {
        // Semaines consécutives où l'objectif hebdomadaire est atteint.
        let mut par_semaine: BTreeMap<i64, i64> = BTreeMap::new();
        for d in &dates {
            *par_semaine.entry(lundi(*d)).or_default() += 1;
        }
        let reussie = |s: i64| par_semaine.get(&s).copied().unwrap_or(0) >= jours_par_semaine;
        let cette_semaine = lundi(aujourdhui);
        let mut s = if reussie(cette_semaine) { cette_semaine } else { cette_semaine - 7 };
        let mut actuelle = 0;
        while reussie(s) {
            actuelle += 1;
            s -= 7;
        }
        let (mut meilleure, mut courante, mut precedente) = (0, 0, i64::MIN);
        for (semaine, n) in &par_semaine {
            if *n < jours_par_semaine {
                continue;
            }
            courante = if *semaine == precedente + 7 { courante + 1 } else { 1 };
            meilleure = meilleure.max(courante);
            precedente = *semaine;
        }
        (actuelle, meilleure)
    };

    // Début du suivi : la création, ou une date validée plus ancienne (rattrapage).
    let debut_suivi = dates.first().map_or(depuis, |p| depuis.min(*p));
    let periode = |debut: i64, fin: i64| -> (i64, i64, Option<i64>) {
        let faits = dates.range(debut..=fin.min(aujourdhui)).count() as i64;
        let ecoules = fin.min(aujourdhui) - debut.max(debut_suivi) + 1;
        let att = attendus(jours_par_semaine, ecoules);
        let taux = (att > 0).then(|| (faits.min(att) * 100 + att / 2) / att);
        (faits, att, taux)
    };
    let l = lundi(aujourdhui);
    let (faits_semaine, attendus_semaine, taux_semaine) = periode(l, l + 6);
    let (debut_mois, fin_mois) = bornes_mois(aujourdhui);
    let (faits_mois, attendus_mois, taux_mois) = periode(debut_mois, fin_mois);

    Stats {
        unite: if quotidienne { "jours" } else { "semaines" }.into(),
        serie_actuelle,
        meilleure_serie,
        faits_semaine,
        attendus_semaine,
        taux_semaine,
        faits_mois,
        attendus_mois,
        taux_mois,
        total: dates.len() as i64,
    }
}

// ---------- Base de données ----------

const COLONNES: &str = "id, nom, objectif, jours_par_semaine, position, depuis, cree_le, modifie_le, cap_id";

fn ligne_habitude(r: &Row) -> rusqlite::Result<Habitude> {
    Ok(Habitude {
        id: r.get(0)?,
        nom: r.get(1)?,
        objectif: r.get(2)?,
        jours_par_semaine: r.get(3)?,
        position: r.get(4)?,
        depuis: r.get(5)?,
        cree_le: r.get(6)?,
        modifie_le: r.get(7)?,
        cap_id: r.get(8)?,
    })
}

pub fn toutes_les_habitudes(conn: &Connection) -> Result<Vec<Habitude>, String> {
    let mut st = conn
        .prepare(&format!("SELECT {COLONNES} FROM habitudes ORDER BY position, id"))
        .map_err(|e| e.to_string())?;
    st.query_map([], ligne_habitude)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

pub fn toutes_les_validations(conn: &Connection) -> Result<Vec<Validation>, String> {
    let mut st = conn
        .prepare("SELECT habitude_id, date FROM validations_habitude ORDER BY habitude_id, date")
        .map_err(|e| e.to_string())?;
    st.query_map([], |r| Ok(Validation { habitude_id: r.get(0)?, date: r.get(1)? }))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

fn lire_habitude(conn: &Connection, id: i64) -> Result<Habitude, String> {
    conn.query_row(
        &format!("SELECT {COLONNES} FROM habitudes WHERE id = ?1"),
        params![id],
        ligne_habitude,
    )
    .optional()
    .map_err(|e| e.to_string())?
    .ok_or_else(|| "introuvable".to_string())
}

/// Toutes les habitudes avec leurs statistiques, calculées pour le jour `jour` (AAAA-MM-JJ).
pub fn lister_habitudes(conn: &Connection, jour: &str) -> Result<Vec<HabitudeSuivie>, String> {
    let aujourdhui = vers_num(jour).ok_or("date_invalide")?;
    let validations = toutes_les_validations(conn)?;
    Ok(toutes_les_habitudes(conn)?
        .into_iter()
        .map(|h| {
            let dates: Vec<String> = validations
                .iter()
                .filter(|v| v.habitude_id == h.id)
                .map(|v| v.date.clone())
                .collect();
            let nums: BTreeSet<i64> = dates.iter().filter_map(|d| vers_num(d)).collect();
            let depuis = vers_num(&h.depuis).unwrap_or(aujourdhui);
            let stats = calculer_stats(&nums, h.jours_par_semaine, depuis, aujourdhui);
            HabitudeSuivie { habitude: h, validations: dates, stats }
        })
        .collect())
}

pub fn creer_habitude(conn: &Connection, saisie: &SaisieHabitude) -> Result<Habitude, String> {
    let s = valider_habitude(saisie)?;
    verifier_cap(conn, s.cap_id)?;
    conn.execute(
        &format!(
            "INSERT INTO habitudes (nom, objectif, jours_par_semaine, position, depuis, cree_le, modifie_le, cap_id)
             VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(position), -1) + 1 FROM habitudes),
                     date('now','+1 hour'), {SQL_MAINTENANT}, {SQL_MAINTENANT}, ?4)"
        ),
        params![s.nom, s.objectif, s.jours_par_semaine, s.cap_id],
    )
    .map_err(|e| e.to_string())?;
    lire_habitude(conn, conn.last_insert_rowid())
}

pub fn modifier_habitude(conn: &Connection, id: i64, saisie: &SaisieHabitude) -> Result<Habitude, String> {
    let s = valider_habitude(saisie)?;
    verifier_cap(conn, s.cap_id)?;
    let n = conn
        .execute(
            &format!(
                "UPDATE habitudes SET nom = ?1, objectif = ?2, jours_par_semaine = ?3, cap_id = ?4,
                        modifie_le = {SQL_MAINTENANT} WHERE id = ?5"
            ),
            params![s.nom, s.objectif, s.jours_par_semaine, s.cap_id, id],
        )
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    lire_habitude(conn, id)
}

/// Supprime l'habitude et tout son historique.
pub fn supprimer_habitude(conn: &Connection, id: i64) -> Result<(), String> {
    let n = conn
        .execute("DELETE FROM habitudes WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err("introuvable".into());
    }
    Ok(())
}

/// Coche ou décoche une habitude pour un jour. Les jours futurs sont refusés.
pub fn cocher(conn: &Connection, id: i64, date: &str, faite: bool, aujourdhui: &str) -> Result<(), String> {
    if !date_valide(date) {
        return Err("date_invalide".into());
    }
    if date > aujourdhui {
        return Err("date_future".into());
    }
    lire_habitude(conn, id)?;
    if faite {
        conn.execute(
            "INSERT OR IGNORE INTO validations_habitude (habitude_id, date) VALUES (?1, ?2)",
            params![id, date],
        )
    } else {
        conn.execute(
            "DELETE FROM validations_habitude WHERE habitude_id = ?1 AND date = ?2",
            params![id, date],
        )
    }
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Les six habitudes de départ prévues par le cahier de conception.
/// Ce sont de vraies habitudes (modifiables, supprimables), pas des exemples.
pub fn inserer_habitudes_initiales(conn: &Connection) -> Result<(), String> {
    let anglais = lire_parametre(conn, "langue").as_deref() == Some("en");
    let liste: [(&str, &str, &str, &str, i64); 6] = [
        ("Lecture", "20 minutes de lecture", "Reading", "20 minutes of reading", 7),
        ("Études / programmation", "1 heure de travail concentré", "Study / programming", "1 hour of focused work", 5),
        ("Sport", "30 minutes d'activité physique", "Exercise", "30 minutes of physical activity", 3),
        ("Limitation des réseaux sociaux", "Moins d'1 heure par jour", "Limit social media", "Less than 1 hour a day", 7),
        ("Sommeil régulier", "Coucher avant 23 h", "Regular sleep", "In bed before 11 pm", 7),
        ("Activité personnelle", "Un moment pour un projet personnel", "Personal activity", "Time for a personal project", 3),
    ];
    for (pos, (nom_fr, obj_fr, nom_en, obj_en, jours)) in liste.iter().enumerate() {
        let (nom, obj) = if anglais { (nom_en, obj_en) } else { (nom_fr, obj_fr) };
        conn.execute(
            &format!(
                "INSERT INTO habitudes (nom, objectif, jours_par_semaine, position, depuis, cree_le, modifie_le)
                 VALUES (?1, ?2, ?3, ?4, date('now','+1 hour'), {SQL_MAINTENANT}, {SQL_MAINTENANT})"
            ),
            params![nom, obj, jours, pos as i64],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Crée les six habitudes de départ une seule fois (jamais recréées après suppression).
pub fn creer_initiales_si_absentes(conn: &Connection) -> Result<(), String> {
    if lire_parametre(conn, "habitudes_initiales_creees").is_some() {
        return Ok(());
    }
    inserer_habitudes_initiales(conn)?;
    ecrire_parametre(conn, "habitudes_initiales_creees", "1")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, tests_outils::ouvrir_avec_exemples, tests_outils::dossier_temp};

    fn n(j: &str) -> i64 {
        vers_num(j).unwrap()
    }

    fn ensemble(jours: &[&str]) -> BTreeSet<i64> {
        jours.iter().map(|j| n(j)).collect()
    }

    #[test]
    fn semaine_complete_d_une_habitude_quotidienne() {
        // Semaine du lundi 07/12/2026 au dimanche 13/12/2026, entièrement cochée.
        let semaine = ensemble(&[
            "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13",
        ]);
        let s = calculer_stats(&semaine, 7, n("2026-12-07"), n("2026-12-13"));
        assert_eq!(s.unite, "jours");
        assert_eq!((s.serie_actuelle, s.meilleure_serie), (7, 7));
        assert_eq!((s.faits_semaine, s.attendus_semaine, s.taux_semaine), (7, 7, Some(100)));
        // Mois de décembre : suivi depuis le 7, donc 7 jours attendus sur 7.
        assert_eq!((s.faits_mois, s.attendus_mois, s.taux_mois), (7, 7, Some(100)));

        // Le lendemain (lundi 14, pas encore coché) : la série tient toujours, nouvelle semaine.
        let s = calculer_stats(&semaine, 7, n("2026-12-07"), n("2026-12-14"));
        assert_eq!(s.serie_actuelle, 7);
        assert_eq!((s.faits_semaine, s.attendus_semaine, s.taux_semaine), (0, 1, Some(0)));
        assert_eq!((s.faits_mois, s.attendus_mois), (7, 8));

        // Le mardi 15 sans rien coché depuis dimanche : la série est cassée.
        let s = calculer_stats(&semaine, 7, n("2026-12-07"), n("2026-12-15"));
        assert_eq!((s.serie_actuelle, s.meilleure_serie), (0, 7));
    }

    #[test]
    fn semaine_avec_un_trou() {
        // Lundi à dimanche, sauf jeudi.
        let jours = ensemble(&["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-11", "2026-12-12", "2026-12-13"]);
        let s = calculer_stats(&jours, 7, n("2026-12-01"), n("2026-12-13"));
        assert_eq!((s.serie_actuelle, s.meilleure_serie), (3, 3));
        assert_eq!((s.faits_semaine, s.attendus_semaine, s.taux_semaine), (6, 7, Some(86)));
        // Suivi depuis le 1er : 6 jours faits sur 13.
        assert_eq!((s.faits_mois, s.attendus_mois, s.taux_mois), (6, 13, Some(46)));
    }

    #[test]
    fn habitude_trois_fois_par_semaine() {
        // Semaine 1 (30/11) : 3 fois ; semaine 2 (07/12) : 3 fois ; semaine 3 (14/12) : 1 fois.
        let jours = ensemble(&[
            "2026-11-30", "2026-12-02", "2026-12-04", "2026-12-07", "2026-12-09", "2026-12-12", "2026-12-14",
        ]);
        let s = calculer_stats(&jours, 3, n("2026-11-30"), n("2026-12-16"));
        assert_eq!(s.unite, "semaines");
        // La semaine en cours n'est pas encore atteinte : la série compte les 2 précédentes.
        assert_eq!((s.serie_actuelle, s.meilleure_serie), (2, 2));
        // Mercredi : 3 jours écoulés → 3 × 3 / 7 ≈ 1 attendu ; 1 fait = 100 %.
        assert_eq!((s.faits_semaine, s.attendus_semaine, s.taux_semaine), (1, 1, Some(100)));
        // Décembre jusqu'au 16 : 16 jours → 3 × 16 / 7 ≈ 7 attendus ; 6 faits → 86 %.
        assert_eq!((s.faits_mois, s.attendus_mois, s.taux_mois), (6, 7, Some(86)));
        assert_eq!(s.total, 7);
    }

    #[test]
    fn rien_n_est_compte_avant_le_debut_du_suivi() {
        let s = calculer_stats(&BTreeSet::new(), 7, n("2026-12-16"), n("2026-12-16"));
        assert_eq!((s.serie_actuelle, s.faits_semaine, s.attendus_semaine, s.taux_semaine), (0, 0, 1, Some(0)));
        assert_eq!(s.attendus_mois, 1);
    }

    #[test]
    fn six_habitudes_initiales_une_seule_fois() {
        let d = dossier_temp("habitudes");
        let chemins = Chemins::depuis_dossier(&d);
        let (conn, _) = ouvrir_avec_exemples(&chemins).unwrap();
        let l = toutes_les_habitudes(&conn).unwrap();
        assert_eq!(l.len(), 6);
        assert_eq!(l[0].nom, "Lecture");
        supprimer_habitude(&conn, l[0].id).unwrap();
        drop(conn);
        let (conn, _) = ouvrir_avec_exemples(&chemins).unwrap();
        assert_eq!(toutes_les_habitudes(&conn).unwrap().len(), 5, "pas de recréation");
    }

    #[test]
    fn crud_et_cocher() {
        let d = dossier_temp("cocher");
        let (conn, _) = ouvrir_avec_exemples(&Chemins::depuis_dossier(&d)).unwrap();
        let mut s = SaisieHabitude { nom: "Méditation".into(), objectif: "10 min".into(), jours_par_semaine: 8, cap_id: None };
        assert_eq!(creer_habitude(&conn, &s).unwrap_err(), "frequence_invalide");
        s.jours_par_semaine = 7;
        let h = creer_habitude(&conn, &s).unwrap();
        assert_eq!(h.position, 6);
        s.nom = "Méditer".into();
        assert_eq!(modifier_habitude(&conn, h.id, &s).unwrap().nom, "Méditer");

        // Cap servi : il doit exister et être un cap ; supprimer le cap détache le rituel.
        use crate::objectifs::{creer_objectif, supprimer_objectif, tests::saisie};
        let cap = creer_objectif(&conn, &saisie("Être en forme", None)).unwrap();
        let jalon = creer_objectif(&conn, &saisie("Semi en mars", Some(cap.id))).unwrap();
        s.cap_id = Some(jalon.id);
        assert_eq!(modifier_habitude(&conn, h.id, &s).unwrap_err(), "cap_introuvable");
        s.cap_id = Some(999);
        assert_eq!(modifier_habitude(&conn, h.id, &s).unwrap_err(), "cap_introuvable");
        s.cap_id = Some(cap.id);
        assert_eq!(modifier_habitude(&conn, h.id, &s).unwrap().cap_id, Some(cap.id));
        supprimer_objectif(&conn, cap.id).unwrap();
        assert_eq!(lire_habitude(&conn, h.id).unwrap().cap_id, None);

        let aujourdhui = "2026-12-16";
        assert_eq!(cocher(&conn, h.id, "2026-12-17", true, aujourdhui).unwrap_err(), "date_future");
        assert_eq!(cocher(&conn, h.id, "2026-13-01", true, aujourdhui).unwrap_err(), "date_invalide");
        for j in ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-16"] {
            cocher(&conn, h.id, j, true, aujourdhui).unwrap();
        }
        cocher(&conn, h.id, "2026-12-15", false, aujourdhui).unwrap();
        let suivie = lister_habitudes(&conn, aujourdhui)
            .unwrap()
            .into_iter()
            .find(|x| x.habitude.id == h.id)
            .unwrap();
        assert_eq!(suivie.validations, vec!["2026-12-14", "2026-12-16"]);
        assert_eq!(suivie.stats.serie_actuelle, 1);

        supprimer_habitude(&conn, h.id).unwrap();
        let reste: i64 = conn
            .query_row("SELECT COUNT(*) FROM validations_habitude WHERE habitude_id = ?1", params![h.id], |r| r.get(0))
            .unwrap();
        assert_eq!(reste, 0, "l'historique part avec l'habitude");
    }
}
