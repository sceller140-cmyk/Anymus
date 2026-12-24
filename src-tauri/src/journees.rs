//! Journées (V2.5, étape 5) : intention du jour et rituels du matin et du soir.
//! Une journée n'existe dans la base que si quelque chose a été enregistré ce jour-là.

use crate::db::SQL_MAINTENANT;
use crate::modele::date_valide;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

const LONGUEUR_INTENTION_MAX: usize = 300;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Journee {
    pub date: String,
    #[serde(default)]
    pub intention: String,
    #[serde(default)]
    pub matin_fait_le: Option<String>,
    #[serde(default)]
    pub soir_fait_le: Option<String>,
}

/// La journée demandée, vide si rien n'est encore enregistré.
pub fn lire_journee(conn: &Connection, date: &str) -> Result<Journee, String> {
    if !date_valide(date) {
        return Err("date_invalide".into());
    }
    let j = conn
        .query_row(
            "SELECT date, intention, matin_fait_le, soir_fait_le FROM journees WHERE date = ?1",
            params![date],
            |r| Ok(Journee { date: r.get(0)?, intention: r.get(1)?, matin_fait_le: r.get(2)?, soir_fait_le: r.get(3)? }),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    Ok(j.unwrap_or(Journee { date: date.into(), ..Default::default() }))
}

pub fn toutes_les_journees(conn: &Connection) -> Result<Vec<Journee>, String> {
    let mut st = conn
        .prepare("SELECT date, intention, matin_fait_le, soir_fait_le FROM journees ORDER BY date")
        .map_err(|e| e.to_string())?;
    let l = st
        .query_map([], |r| Ok(Journee { date: r.get(0)?, intention: r.get(1)?, matin_fait_le: r.get(2)?, soir_fait_le: r.get(3)? }))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(l)
}

pub fn verifier_journee(j: &Journee) -> Result<(), String> {
    if !date_valide(&j.date) {
        return Err("date_invalide".into());
    }
    if j.intention.chars().count() > LONGUEUR_INTENTION_MAX {
        return Err("texte_trop_long".into());
    }
    Ok(())
}

pub fn definir_intention(conn: &Connection, date: &str, intention: &str) -> Result<Journee, String> {
    let intention = intention.trim();
    verifier_journee(&Journee { date: date.into(), intention: intention.into(), ..Default::default() })?;
    conn.execute(
        "INSERT INTO journees (date, intention) VALUES (?1, ?2)
         ON CONFLICT(date) DO UPDATE SET intention = excluded.intention",
        params![date, intention],
    )
    .map_err(|e| e.to_string())?;
    lire_journee(conn, date)
}

/// Note que le rituel du matin ou du soir a été fait (ou écarté avec « Plus tard »).
pub fn marquer_rituel(conn: &Connection, date: &str, moment: &str) -> Result<Journee, String> {
    if !date_valide(date) {
        return Err("date_invalide".into());
    }
    let colonne = match moment {
        "matin" => "matin_fait_le",
        "soir" => "soir_fait_le",
        _ => return Err("valeur_invalide".into()),
    };
    conn.execute(
        &format!(
            "INSERT INTO journees (date, {colonne}) VALUES (?1, {SQL_MAINTENANT})
             ON CONFLICT(date) DO UPDATE SET {colonne} = {SQL_MAINTENANT}"
        ),
        params![date],
    )
    .map_err(|e| e.to_string())?;
    lire_journee(conn, date)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};

    #[test]
    fn intention_et_rituels() {
        let d = dossier_temp("journees");
        let (conn, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        let j = lire_journee(&conn, "2026-12-24").unwrap();
        assert_eq!(j, Journee { date: "2026-12-24".into(), ..Default::default() });
        assert!(toutes_les_journees(&conn).unwrap().is_empty());
        let j = definir_intention(&conn, "2026-12-24", "  Finir l'étape 5 ").unwrap();
        assert_eq!(j.intention, "Finir l'étape 5");
        let j = marquer_rituel(&conn, "2026-12-24", "matin").unwrap();
        assert!(j.matin_fait_le.is_some() && j.soir_fait_le.is_none());
        assert_eq!(j.intention, "Finir l'étape 5", "l'intention est gardée");
        let j = marquer_rituel(&conn, "2026-12-24", "soir").unwrap();
        assert!(j.soir_fait_le.is_some());
        assert_eq!(marquer_rituel(&conn, "2026-12-24", "midi").unwrap_err(), "valeur_invalide");
        assert_eq!(definir_intention(&conn, "2026-02-30", "x").unwrap_err(), "date_invalide");
        assert_eq!(toutes_les_journees(&conn).unwrap().len(), 1);
    }
}
