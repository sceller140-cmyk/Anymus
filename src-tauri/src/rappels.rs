//! Notifications Windows (V2.5, étape 11) : fin d'une session de Focus, rappel du rituel du matin à
//! l'heure choisie, rappel 10 minutes avant un événement. Chacune se désactive dans les Réglages.
//! Un veilleur (lib.rs) appelle `rappels_dus` toutes les 20 secondes ; tout est calculé ici, sur la
//! base locale, en heure d'Afrique/Douala. Le calcul ne dépend pas de l'interface : une session de
//! Focus qui se termine pendant que la fenêtre est réduite est bien signalée.

use crate::focus::{secondes_restantes, session_en_cours};
use crate::modele::reglage;
use rusqlite::{Connection, OptionalExtension, params};
use std::collections::HashSet;

const DECALAGE_LOCAL_S: i64 = 3600;
/// Le rappel du matin n'est plus envoyé trois heures après l'heure choisie.
const FENETRE_MATIN_MIN: i64 = 180;
/// Rappel des événements : 10 minutes avant.
pub const AVANCE_EVENEMENT_MIN: i64 = 10;

/// Ce qui a déjà été signalé (pour ne jamais envoyer deux fois la même notification).
#[derive(Default)]
pub struct Deja {
    focus: HashSet<i64>,
    matin: Option<String>,
    evenements: HashSet<(i64, String, String)>,
}

#[derive(Debug, PartialEq)]
pub struct Rappel {
    pub titre: String,
    pub corps: String,
}

/// Jour local (AAAA-MM-JJ) et minute du jour à l'instant `t` (secondes UTC).
fn local(t: i64) -> (String, i64) {
    let l = t + DECALAGE_LOCAL_S;
    let jour = crate::focus::iso(l)[..10].to_string();
    (jour, l.rem_euclid(86_400) / 60)
}

fn minutes(hhmm: &str) -> Option<i64> {
    let (h, m) = hhmm.split_once(':')?;
    Some(h.parse::<i64>().ok()? * 60 + m.parse::<i64>().ok()?)
}

pub fn rappels_dus(conn: &Connection, t: i64, deja: &mut Deja) -> Result<Vec<Rappel>, String> {
    let mut res = Vec::new();
    let (jour, maintenant) = local(t);

    // Fin d'une session de Focus (pas pendant une pause).
    if reglage(conn, "notif_focus") == "1" {
        if let Some(s) = session_en_cours(conn)? {
            if s.en_pause_depuis.is_none() && secondes_restantes(&s, t) <= 0 && deja.focus.insert(s.id) {
                let titre: Option<String> = match s.tache_id {
                    Some(id) => conn
                        .query_row("SELECT titre FROM taches WHERE id = ?1", params![id], |r| r.get(0))
                        .optional()
                        .map_err(|e| e.to_string())?,
                    None => None,
                };
                res.push(Rappel {
                    titre: "Focus terminé".into(),
                    corps: match titre {
                        Some(x) => format!("{} min sur {x}", s.duree_prevue_min),
                        None => format!("{} min de concentration", s.duree_prevue_min),
                    },
                });
            }
        }
    }

    // Rituel du matin : à l'heure choisie (et dans les trois heures), s'il n'est pas déjà fait.
    if reglage(conn, "notif_matin") == "1" && deja.matin.as_deref() != Some(&jour) {
        if let Some(h) = minutes(&reglage(conn, "heure_matin")) {
            if maintenant >= h && maintenant < h + FENETRE_MATIN_MIN {
                let fait: Option<Option<String>> = conn
                    .query_row("SELECT matin_fait_le FROM journees WHERE date = ?1", params![jour], |r| r.get(0))
                    .optional()
                    .map_err(|e| e.to_string())?;
                deja.matin = Some(jour.clone());
                if fait.flatten().is_none() {
                    res.push(Rappel {
                        titre: "Rituel du matin".into(),
                        corps: "Ton intention et tes trois priorités du jour t'attendent.".into(),
                    });
                }
            }
        }
    }

    // Événements d'aujourd'hui qui commencent dans les 10 prochaines minutes.
    if reglage(conn, "notif_evenements") == "1" {
        let mut st = conn
            .prepare("SELECT id, titre, heure_debut FROM evenements WHERE date = ?1 AND heure_debut IS NOT NULL ORDER BY heure_debut")
            .map_err(|e| e.to_string())?;
        let lignes = st
            .query_map(params![jour], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))
            .map_err(|e| e.to_string())?;
        for l in lignes {
            let (id, titre, heure) = l.map_err(|e| e.to_string())?;
            let Some(debut) = minutes(&heure) else { continue };
            let reste = debut - maintenant;
            if reste > 0 && reste <= AVANCE_EVENEMENT_MIN && deja.evenements.insert((id, jour.clone(), heure.clone())) {
                res.push(Rappel {
                    titre: format!("Dans {reste} min : {titre}"),
                    corps: format!("À {}", heure.replacen(':', " h ", 1)),
                });
            }
        }
    }
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Chemins, ecrire_parametre, ouvrir_au_demarrage, tests_outils::dossier_temp};
    use crate::focus::{demarrer, mettre_en_pause};

    const T0: i64 = 1_798_102_800; // 2026-12-24T09:00:00Z, 10 h à Douala

    fn base(nom: &str) -> Connection {
        let (c, _) = ouvrir_au_demarrage(&Chemins::depuis_dossier(&dossier_temp(nom))).unwrap();
        c
    }

    #[test]
    fn fin_de_focus_une_seule_fois_et_pas_en_pause() {
        let c = base("rappels-focus");
        let mut d = Deja::default();
        demarrer(&c, None, 25, 5, T0).unwrap();
        assert!(rappels_dus(&c, T0 + 24 * 60, &mut d).unwrap().is_empty());
        let r = rappels_dus(&c, T0 + 25 * 60, &mut d).unwrap();
        assert_eq!(r, vec![Rappel { titre: "Focus terminé".into(), corps: "25 min de concentration".into() }]);
        assert!(rappels_dus(&c, T0 + 26 * 60, &mut d).unwrap().is_empty());
        // En pause : le temps est figé, pas de notification.
        let c2 = base("rappels-focus-pause");
        let s = demarrer(&c2, None, 25, 5, T0).unwrap();
        mettre_en_pause(&c2, s.id, T0 + 60).unwrap();
        assert!(rappels_dus(&c2, T0 + 40 * 60, &mut Deja::default()).unwrap().is_empty());
        // Réglage coupé : rien.
        let c3 = base("rappels-focus-coupe");
        ecrire_parametre(&c3, "notif_focus", "0").unwrap();
        demarrer(&c3, None, 25, 5, T0).unwrap();
        assert!(rappels_dus(&c3, T0 + 30 * 60, &mut Deja::default()).unwrap().is_empty());
    }

    #[test]
    fn rituel_du_matin_a_l_heure_choisie() {
        let c = base("rappels-matin");
        let mut d = Deja::default();
        // Désactivé par défaut.
        assert!(rappels_dus(&c, T0, &mut d).unwrap().is_empty());
        ecrire_parametre(&c, "notif_matin", "1").unwrap();
        ecrire_parametre(&c, "heure_matin", "10:30").unwrap();
        assert!(rappels_dus(&c, T0, &mut d).unwrap().is_empty()); // 10 h : trop tôt
        assert_eq!(rappels_dus(&c, T0 + 1800, &mut d).unwrap().len(), 1); // 10 h 30
        assert!(rappels_dus(&c, T0 + 2400, &mut d).unwrap().is_empty()); // une fois par jour
        // Rituel déjà fait : rien.
        let c2 = base("rappels-matin-fait");
        ecrire_parametre(&c2, "notif_matin", "1").unwrap();
        c2.execute("INSERT INTO journees (date, matin_fait_le) VALUES ('2026-12-24', 'x')", []).unwrap();
        assert!(rappels_dus(&c2, T0, &mut Deja::default()).unwrap().is_empty());
        // Plus de trois heures après : rien.
        let c3 = base("rappels-matin-tard");
        ecrire_parametre(&c3, "notif_matin", "1").unwrap();
        ecrire_parametre(&c3, "heure_matin", "06:00").unwrap();
        assert!(rappels_dus(&c3, T0, &mut Deja::default()).unwrap().is_empty());
    }

    #[test]
    fn evenement_dix_minutes_avant() {
        let c = base("rappels-evenement");
        c.execute_batch(
            "DELETE FROM evenements;
             INSERT INTO evenements (titre, date, heure_debut, cree_le, modifie_le) VALUES
               ('Cours de maths', '2026-12-24', '10:08', 'x', 'x'),
               ('Plus tard', '2026-12-24', '11:00', 'x', 'x'),
               ('Demain', '2026-12-25', '10:05', 'x', 'x');",
        )
        .unwrap();
        let mut d = Deja::default();
        assert!(rappels_dus(&c, T0, &mut d).unwrap().is_empty()); // option désactivée par défaut
        ecrire_parametre(&c, "notif_evenements", "1").unwrap();
        let r = rappels_dus(&c, T0, &mut d).unwrap();
        assert_eq!(r, vec![Rappel { titre: "Dans 8 min : Cours de maths".into(), corps: "À 10 h 08".into() }]);
        assert!(rappels_dus(&c, T0 + 60, &mut d).unwrap().is_empty());
    }
}
