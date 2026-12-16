//! Calculs sur les dates « jour » (AAAA-MM-JJ), sans dépendance externe.
//! Un jour est converti en nombre de jours depuis le 1er janvier 1970 pour faire des
//! additions, trouver le lundi de la semaine ou le premier du mois.

use rusqlite::Connection;

/// Nombre de jours depuis le 01/01/1970 (algorithme de H. Hinnant).
pub fn vers_num(jour: &str) -> Option<i64> {
    if !crate::modele::date_valide(jour) {
        return None;
    }
    let a: i64 = jour[0..4].parse().ok()?;
    let m: i64 = jour[5..7].parse().ok()?;
    let j: i64 = jour[8..10].parse().ok()?;
    let a = if m <= 2 { a - 1 } else { a };
    let ere = a.div_euclid(400);
    let ade = a - ere * 400;
    let mp = (m + 9) % 12;
    let jda = (153 * mp + 2) / 5 + j - 1;
    let jde = ade * 365 + ade / 4 - ade / 100 + jda;
    Some(ere * 146_097 + jde - 719_468)
}

/// Inverse de `vers_num`.
pub fn depuis_num(n: i64) -> String {
    let z = n + 719_468;
    let ere = z.div_euclid(146_097);
    let jde = z - ere * 146_097;
    let ade = (jde - jde / 1460 + jde / 36_524 - jde / 146_096) / 365;
    let jda = jde - (365 * ade + ade / 4 - ade / 100);
    let mp = (5 * jda + 2) / 153;
    let j = jda - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let a = ade + ere * 400 + if m <= 2 { 1 } else { 0 };
    format!("{a:04}-{m:02}-{j:02}")
}

/// Jour de la semaine : 0 = lundi … 6 = dimanche.
pub fn jour_semaine(n: i64) -> i64 {
    (n + 3).rem_euclid(7)
}

/// Lundi de la semaine qui contient ce jour.
pub fn lundi(n: i64) -> i64 {
    n - jour_semaine(n)
}

/// Premier et dernier jour du mois qui contient ce jour.
pub fn bornes_mois(n: i64) -> (i64, i64) {
    let jour = depuis_num(n);
    let premier = vers_num(&format!("{}-01", &jour[0..7])).unwrap_or(n);
    let (a, m): (i64, i64) = (jour[0..4].parse().unwrap_or(1970), jour[5..7].parse().unwrap_or(1));
    let (a2, m2) = if m == 12 { (a + 1, 1) } else { (a, m + 1) };
    let suivant = vers_num(&format!("{a2:04}-{m2:02}-01")).unwrap_or(n + 1);
    (premier, suivant - 1)
}

/// Aujourd'hui en heure de Douala (UTC+1, sans heure d'été), calculé par SQLite.
pub fn aujourdhui(conn: &Connection) -> Result<String, String> {
    conn.query_row("SELECT date('now','+1 hour')", [], |r| r.get(0))
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aller_retour_et_semaines() {
        for j in ["1970-01-01", "2024-02-29", "2026-12-16", "2000-03-01", "2027-01-01"] {
            assert_eq!(depuis_num(vers_num(j).unwrap()), j);
        }
        assert_eq!(vers_num("1970-01-01"), Some(0));
        // Le 16/12/2026 est un mercredi ; son lundi est le 14/12/2026.
        let n = vers_num("2026-12-16").unwrap();
        assert_eq!(jour_semaine(n), 2);
        assert_eq!(depuis_num(lundi(n)), "2026-12-14");
        let (d, f) = bornes_mois(vers_num("2028-02-10").unwrap());
        assert_eq!((depuis_num(d), depuis_num(f)), ("2028-02-01".into(), "2028-02-29".into()));
        let (d, f) = bornes_mois(n);
        assert_eq!((depuis_num(d), depuis_num(f)), ("2026-12-01".into(), "2026-12-31".into()));
        assert_eq!(vers_num("2026-02-30"), None);
    }
}
