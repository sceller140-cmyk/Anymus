//! Premier lancement guidé (V2.5, étape 11). Il ne s'affiche que sur une base neuve (paramètre
//! `accueil_guide` = « a_faire », posé à la création de la base) et jamais si des données existent.

use crate::db::{ecrire_parametre, lire_parametre};
use crate::habitudes::{SaisieHabitude, creer_habitude, inserer_habitudes_initiales};
use crate::modele::definir_parametre;
use crate::objectifs::{SaisieObjectif, creer_objectif};
use rusqlite::Connection;

/// Suggestions de rituels proposées au premier lancement : (nom, objectif, jours par semaine).
pub const SUGGESTIONS: [(&str, &str, i64); 6] = [
    ("Lecture", "20 minutes de lecture", 7),
    ("Sport", "30 minutes d'activité physique", 3),
    ("Code", "1 heure de travail concentré", 5),
    ("Sommeil régulier", "Coucher avant 23 h", 7),
    ("Réseaux sociaux limités", "Moins d'1 heure par jour", 7),
    ("Activité perso", "Un moment pour un projet personnel", 3),
];

/// Vrai si le premier lancement guidé doit s'afficher : base neuve, et toujours vide.
pub fn a_faire(conn: &Connection) -> Result<bool, String> {
    if lire_parametre(conn, "accueil_guide").as_deref() != Some("a_faire") {
        return Ok(false);
    }
    let n: i64 = conn
        .query_row(
            "SELECT (SELECT COUNT(*) FROM taches) + (SELECT COUNT(*) FROM evenements)
                  + (SELECT COUNT(*) FROM objectifs) + (SELECT COUNT(*) FROM habitudes)",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if n > 0 {
        // Des données sont arrivées autrement (import) : le guide n'a plus lieu d'être.
        ecrire_parametre(conn, "accueil_guide", "fait")?;
        return Ok(false);
    }
    Ok(true)
}

/// Fin du guide : prénom, premier cap (facultatif) et rituels choisis (trois au plus).
pub fn terminer(conn: &mut Connection, prenom: &str, cap: &str, rituels: &[String]) -> Result<(), String> {
    if rituels.len() > 3 {
        return Err("trop_de_rituels".into());
    }
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    if !prenom.trim().is_empty() {
        definir_parametre(&tx, "prenom", prenom)?;
    }
    if !cap.trim().is_empty() {
        creer_objectif(
            &tx,
            &SaisieObjectif {
                parent_id: None,
                type_: "cap".into(),
                niveau: "long_terme".into(),
                titre: cap.trim().into(),
                description: String::new(),
                date_debut: None,
                date_fin: None,
                statut: "en_cours".into(),
                progression_manuelle: None,
                important: false,
            },
        )?;
    }
    for nom in rituels {
        let (objectif, jours) = SUGGESTIONS
            .iter()
            .find(|(n, _, _)| n == nom)
            .map(|(_, o, j)| (o.to_string(), *j))
            .unwrap_or((String::new(), 7));
        creer_habitude(&tx, &SaisieHabitude { nom: nom.clone(), objectif, jours_par_semaine: jours, cap_id: None })?;
    }
    ecrire_parametre(&tx, "accueil_guide", "fait")?;
    tx.commit().map_err(|e| e.to_string())
}

/// « Explorer avec des données d'exemple » : les exemples habituels (marqués et supprimables)
/// et les six rituels de départ.
pub fn avec_exemples(conn: &mut Connection) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM parametres WHERE cle = 'demo_injectee'", []).map_err(|e| e.to_string())?;
    crate::db::injecter_demo_si_premier_lancement(&tx)?;
    inserer_habitudes_initiales(&tx)?;
    ecrire_parametre(&tx, "accueil_guide", "fait")?;
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, ouvrir_au_demarrage, tests_outils::dossier_temp};

    fn compter(c: &Connection, table: &str) -> i64 {
        c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn base_neuve_vide_et_guide_propose() {
        let (c, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&dossier_temp("accueil-neuve"))).unwrap();
        assert!(a_faire(&c).unwrap());
        assert_eq!(compter(&c, "taches") + compter(&c, "habitudes") + compter(&c, "evenements"), 0);
    }

    #[test]
    fn guide_jamais_sur_une_base_existante() {
        let d = dossier_temp("accueil-existante");
        // Base créée avant l'étape 11 : aucun paramètre accueil_guide.
        {
            let (c, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
            c.execute("DELETE FROM parametres WHERE cle = 'accueil_guide'", []).unwrap();
            c.execute("INSERT INTO taches (titre, cree_le, modifie_le) VALUES ('Ma tâche', 'x', 'x')", []).unwrap();
        }
        let (c, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&d)).unwrap();
        assert!(!a_faire(&c).unwrap());
        // Le paramètre posé, mais des données présentes (import) : pas de guide non plus.
        ecrire_parametre(&c, "accueil_guide", "a_faire").unwrap();
        assert!(!a_faire(&c).unwrap());
        assert_eq!(lire_parametre(&c, "accueil_guide").as_deref(), Some("fait"));
        // Rien n'est réinjecté à la réouverture.
        assert_eq!(compter(&c, "taches"), 1);
    }

    #[test]
    fn terminer_cree_prenom_cap_et_rituels() {
        let (mut c, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&dossier_temp("accueil-fin"))).unwrap();
        terminer(&mut c, "Clive", "Devenir développeur", &["Lecture".into(), "Code".into(), "Piano".into()]).unwrap();
        assert_eq!(lire_parametre(&c, "prenom").as_deref(), Some("Clive"));
        assert_eq!(compter(&c, "objectifs"), 1);
        let jours: Vec<(String, i64)> = c
            .prepare("SELECT nom, jours_par_semaine FROM habitudes ORDER BY position")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        assert_eq!(jours, vec![("Lecture".into(), 7), ("Code".into(), 5), ("Piano".into(), 7)]);
        assert!(!a_faire(&c).unwrap());
        assert!(terminer(&mut c, "", "", &["a".into(), "b".into(), "c".into(), "d".into()]).is_err());
    }

    #[test]
    fn exemples_marques_et_supprimables() {
        let (mut c, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&dossier_temp("accueil-exemples"))).unwrap();
        avec_exemples(&mut c).unwrap();
        let demo: i64 = c.query_row("SELECT COUNT(*) FROM taches WHERE demo = 1", [], |r| r.get(0)).unwrap();
        assert_eq!(demo, compter(&c, "taches"));
        assert!(demo > 0);
        assert_eq!(compter(&c, "habitudes"), 6);
        crate::modele::effacer_demo(&mut c).unwrap();
        assert_eq!(compter(&c, "taches"), 0);
        assert!(!a_faire(&c).unwrap());
    }
}
