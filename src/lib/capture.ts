// Lecture du français pour la capture rapide (Ctrl K), V2.5 étape 6.
// Module isolé : aucune dépendance, aucun service en ligne. Testé par src/lib/capture.test.ts
// (lancer `npm test`). Les dates sont des jours locaux AAAA-MM-JJ, heure du Cameroun (UTC+1) :
// l'appelant fournit le jour et l'heure de référence.
//
// Exemple : « Rendre le TP vendredi 14h !urgent #cours » donne la tâche « Rendre le TP »,
// prévue vendredi prochain à 14:00, priorité urgente, reliée à l'objectif dont le titre contient « cours ».

export type GenreCapture = "tache" | "evenement";
export type PrioriteCapture = "basse" | "normale" | "elevee" | "urgente";

export interface Etiquette {
  type: "date" | "heure" | "duree" | "priorite" | "objectif" | "categorie" | "evenement";
  texte: string;
}

export interface Lecture {
  genre: GenreCapture;
  titre: string;
  jour: string | null; // AAAA-MM-JJ
  heure: string | null; // HH:MM
  duree: number | null; // minutes
  priorite: PrioriteCapture | null;
  objectifId: number | null;
  categorie: string | null;
  etiquettes: Etiquette[];
}

export interface Contexte {
  jour: string; // aujourd'hui, AAAA-MM-JJ
  heure: string; // maintenant, HH:MM
  objectifs?: { id: number; titre: string }[];
}

// ---------- Dates (calculs en UTC sur des jours, sans fuseau) ----------

const versDate = (j: string) => new Date(Date.UTC(+j.slice(0, 4), +j.slice(5, 7) - 1, +j.slice(8, 10)));
const versJour = (d: Date) => d.toISOString().slice(0, 10);
export const ajouter = (j: string, n: number) => {
  const d = versDate(j);
  d.setUTCDate(d.getUTCDate() + n);
  return versJour(d);
};
/** 0 = lundi … 6 = dimanche. */
const jourSemaine = (j: string) => (versDate(j).getUTCDay() + 6) % 7;
const joursDansMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate(); // m de 1 à 12
const format = (a: number, m: number, j: number) => `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Le prochain jour `jour` du mois (aujourd'hui compris) qui existe : « le 31 » saute les mois de 30 jours. */
function prochainQuantieme(ref: string, q: number): string | null {
  if (q < 1 || q > 31) return null;
  let a = +ref.slice(0, 4);
  let m = +ref.slice(5, 7);
  for (let i = 0; i < 13; i++) {
    if (q <= joursDansMois(a, m)) {
      const d = format(a, m, q);
      if (d >= ref) return d;
    }
    m++;
    if (m > 12) {
      m = 1;
      a++;
    }
  }
  return null;
}

/** Jour et mois donnés : cette année, ou l'année suivante si la date est passée. 29 février compris. */
function prochaineDate(ref: string, q: number, m: number, annee?: number): string | null {
  if (m < 1 || m > 12 || q < 1) return null;
  if (annee !== undefined) return q <= joursDansMois(annee, m) ? format(annee, m, q) : null;
  const a = +ref.slice(0, 4);
  for (let i = 0; i < 9; i++) {
    if (q <= joursDansMois(a + i, m)) {
      const d = format(a + i, m, q);
      if (d >= ref) return d;
    }
  }
  return null;
}

/** Texte court d'un jour : « aujourd'hui », « demain », « vendredi », « lundi 5 janv. ». */
export function nommerJour(j: string, ref: string): string {
  const ecart = Math.round((versDate(j).getTime() - versDate(ref).getTime()) / 86_400_000);
  if (ecart === 0) return "aujourd'hui";
  if (ecart === 1) return "demain";
  if (ecart === 2) return "après-demain";
  const nom = JOURS[jourSemaine(j)];
  if (ecart > 0 && ecart < 7) return nom;
  const annee = j.slice(0, 4) !== ref.slice(0, 4) ? ` ${j.slice(0, 4)}` : "";
  return `${nom} ${+j.slice(8, 10)} ${MOIS_COURTS[+j.slice(5, 7) - 1]}${annee}`;
}

const enMinutes = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
export const enHeure = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const nommerDuree = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}`);

/** Minuscules sans accents, même longueur que l'original (les positions restent valables). */
export function normaliser(s: string): string {
  let r = "";
  for (const c of s) {
    const n = c.normalize("NFD")[0].toLowerCase();
    r += n.length === c.length ? n : c.toLowerCase();
  }
  return r.replace(/’/g, "'");
}

// ---------- Lecture ----------

const B = "(?<![\\p{L}\\d])"; // début de mot
const F = "(?![\\p{L}\\d])"; // fin de mot

const PRIORITES: Record<string, PrioriteCapture> = {
  urgent: "urgente",
  urgente: "urgente",
  haute: "elevee",
  haut: "elevee",
  elevee: "elevee",
  important: "elevee",
  normale: "normale",
  normal: "normale",
  basse: "basse",
  bas: "basse",
};
const LIBELLES_PRIORITE: Record<PrioriteCapture, string> = { urgente: "urgente", elevee: "haute", normale: "normale", basse: "basse" };

export function lire(texte: string, ctx: Contexte): Lecture {
  let reste = texte; // le texte d'origine, où les morceaux reconnus sont effacés
  let n = normaliser(texte); // même texte, normalisé, pour la recherche
  const res: Lecture = {
    genre: "tache",
    titre: "",
    jour: null,
    heure: null,
    duree: null,
    priorite: null,
    objectifId: null,
    categorie: null,
    etiquettes: [],
  };

  /** Cherche un motif dans le texte normalisé ; s'il est trouvé, l'efface et renvoie la correspondance. */
  const prendre = (motif: string, accepter?: (m: RegExpExecArray) => boolean): RegExpExecArray | null => {
    const re = new RegExp(motif, "gu");
    let m: RegExpExecArray | null;
    while ((m = re.exec(n))) {
      if (!accepter || accepter(m)) {
        const debut = m.index;
        const fin = debut + m[0].length;
        reste = reste.slice(0, debut) + " ".repeat(fin - debut) + reste.slice(fin);
        n = n.slice(0, debut) + " ".repeat(fin - debut) + n.slice(fin);
        return m;
      }
      if (m[0].length === 0) re.lastIndex++;
    }
    return null;
  };

  // 1. Événement : le texte commence par « rdv » ou « événement ».
  if (prendre(`^\\s*(rdv|rendez-vous|evenement|evt)${F}\\s*:?`)) {
    res.genre = "evenement";
    res.etiquettes.push({ type: "evenement", texte: "événement" });
  }

  // 2. Priorité et objectif.
  const p = prendre(`!(\\p{L}+)`, (m) => m[1] in PRIORITES);
  if (p) {
    res.priorite = PRIORITES[p[1]];
    res.etiquettes.push({ type: "priorite", texte: `priorité ${LIBELLES_PRIORITE[res.priorite]}` });
  }
  const h = prendre(`#([\\p{L}\\d_-]+)`);
  if (h) {
    const mot = normaliser(h[1]);
    const objectif = (ctx.objectifs ?? []).find((o) => normaliser(o.titre).includes(mot));
    if (objectif) {
      res.objectifId = objectif.id;
      res.etiquettes.push({ type: "objectif", texte: objectif.titre });
    } else {
      // Le mot devient la catégorie, écrit comme dans le texte.
      res.categorie = texte.slice(h.index + 1, h.index + h[0].length);
      res.etiquettes.push({ type: "categorie", texte: res.categorie });
    }
  }

  // 3. Durée en minutes : « 30min », « 45 minutes ».
  const dm = prendre(`${B}(?:pendant\\s+)?(\\d{1,4})\\s?(?:min|mins|minutes?|mn)${F}`);
  if (dm) res.duree = +dm[1];

  // 4. Date.
  let jour: string | null = null;
  const ref = ctx.jour;
  const nomsMois = MOIS.join("|");
  const nomsJours = JOURS.join("|");
  let m: RegExpExecArray | null;
  if ((m = prendre(`${B}apres[- ]demain${F}`))) jour = ajouter(ref, 2);
  else if ((m = prendre(`${B}(?:aujourd'hui|auj)${F}`))) jour = ref;
  else if ((m = prendre(`${B}demain${F}`))) jour = ajouter(ref, 1);
  else if ((m = prendre(`${B}(?:le\\s+)?(\\d{1,2}|1er)\\s+(${nomsMois})(?:\\s+(\\d{4}))?${F}`))) {
    jour = prochaineDate(ref, parseInt(m[1], 10), MOIS.indexOf(m[2]) + 1, m[3] ? +m[3] : undefined);
  } else if ((m = prendre(`${B}(?:le\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?${F}`))) {
    const annee = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : undefined;
    jour = prochaineDate(ref, +m[1], +m[2], annee);
  } else if ((m = prendre(`${B}(?:(?:ce|le)\\s+)?(${nomsJours})(\\s+prochain)?${F}`))) {
    // Le prochain jour de ce nom, aujourd'hui compris ; « lundi prochain » = celui de la semaine suivante.
    const cible = JOURS.indexOf(m[1]);
    const actuel = jourSemaine(ref);
    jour = m[2] ? ajouter(ref, 7 - actuel + cible) : ajouter(ref, (cible - actuel + 7) % 7);
  } else if ((m = prendre(`${B}le\\s+(\\d{1,2}|1er)${F}(?!\\s*(?:h|:|min|/))`))) {
    // « le 19 » : seulement avec « le », pour ne pas lire « Chapitre 3 » comme une date.
    jour = prochainQuantieme(ref, parseInt(m[1], 10));
  }

  // 5. Heure et durée en heures. « à 9h », « 14h », « 14h30 », « 14:30 » sont des heures ;
  // « 1h30 » ou « 2h » sans « à » devant (moins de 5 h) sont des durées.
  const heureOuDuree = (texteH: RegExpExecArray, aDevant: boolean, deuxPoints: boolean) => {
    const hh = +texteH[2];
    const mm = texteH[3] ? +texteH[3] : 0;
    if (hh > 23 || mm > 59) return;
    if (!aDevant && !deuxPoints && hh < 5 && res.duree === null) res.duree = hh * 60 + mm;
    else if (res.heure === null) res.heure = enHeure(hh * 60 + mm);
  };
  for (let i = 0; i < 2; i++) {
    const t = prendre(`${B}(a\\s+|vers\\s+)?(\\d{1,2})(?:h|:)(\\d{2})?${F}`, (x) => +x[2] < 24 && (!x[3] || +x[3] < 60));
    if (!t) break;
    heureOuDuree(t, !!t[1], t[0].includes(":"));
  }
  if (jour === null && res.heure !== null) {
    // Une heure sans date : aujourd'hui si elle n'est pas passée, sinon demain.
    jour = res.heure >= ctx.heure ? ref : ajouter(ref, 1);
  }
  res.jour = jour;
  if (jour) res.etiquettes.push({ type: "date", texte: nommerJour(jour, ref) });
  if (res.heure) res.etiquettes.push({ type: "heure", texte: res.heure.replace(":", " h ").replace(" h 00", " h") });
  if (res.duree) res.etiquettes.push({ type: "duree", texte: nommerDuree(res.duree) });

  // 6. Le reste devient le titre (sans les petits mots laissés seuls en bout de phrase).
  let titre = reste.replace(/\s+/g, " ").trim();
  const orphelins = /(?:^|\s)(?:à|a|le|la|pour|ce|vers|pendant|de|du|:|-|,)$/iu;
  while (orphelins.test(titre)) titre = titre.replace(orphelins, "").trim();
  titre = titre.replace(/^(?::|-|,)\s*/, "");
  res.titre = titre;
  const ordre: Etiquette["type"][] = ["evenement", "date", "heure", "duree", "priorite", "objectif", "categorie"];
  res.etiquettes.sort((a, b) => ordre.indexOf(a.type) - ordre.indexOf(b.type));
  return res;
}

/** Heure de fin à partir d'un début et d'une durée (sans dépasser 23:59). */
export function finDepuis(debut: string, duree: number): string {
  return enHeure(Math.min(enMinutes(debut) + duree, 23 * 60 + 59));
}

/** Commande « aller » : « jour », « semaine », « cap », « réglages ». */
export function lireAller(texte: string): "jour" | "semaine" | "cap" | "parametres" | null {
  const n = normaliser(texte.trim());
  if (n === "jour") return "jour";
  if (n === "semaine") return "semaine";
  if (n === "cap") return "cap";
  if (n === "reglages" || n === "parametres") return "parametres";
  return null;
}
