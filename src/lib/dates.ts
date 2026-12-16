// Outils de dates. Anymus raisonne en heure d'Afrique/Douala (UTC+1, sans heure d'été).
// Les dates « jour » sont des chaînes AAAA-MM-JJ ; on les manipule comme des dates UTC
// pour éviter tout décalage lié au fuseau de l'ordinateur.

export const FUSEAU = "Africa/Douala";

const formatJour = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSEAU,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Date locale (Douala) d'un instant, au format AAAA-MM-JJ. */
export function jourLocal(instant: Date = new Date()): string {
  return formatJour.format(instant);
}

/** Aujourd'hui (Douala). */
export function aujourdhui(): string {
  return jourLocal(new Date());
}

/** Heure locale HH:MM (Douala). */
export function heureLocale(instant: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSEAU,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}

/** Heure (0-23) locale. */
export function heureDuJour(instant: Date = new Date()): number {
  return Number(heureLocale(instant).slice(0, 2));
}

/** Date locale d'un horodatage ISO UTC (ex. termine_le). */
export function jourDepuisIso(iso: string): string {
  return jourLocal(new Date(iso));
}

function versDate(jour: string): Date {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j));
}

function versJour(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function ajouterJours(jour: string, n: number): string {
  const d = versDate(jour);
  d.setUTCDate(d.getUTCDate() + n);
  return versJour(d);
}

export function ajouterMois(jour: string, n: number): string {
  const d = versDate(jour);
  const cible = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  return versJour(cible);
}

/** Lundi de la semaine qui contient ce jour. */
export function debutSemaine(jour: string): string {
  const d = versDate(jour);
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  return ajouterJours(jour, -decalage);
}

export function premierDuMois(jour: string): string {
  return jour.slice(0, 8) + "01";
}

/** Les 42 jours (6 semaines, du lundi) affichés dans la grille d'un mois. */
export function grilleMois(jour: string): string[] {
  const debut = debutSemaine(premierDuMois(jour));
  return Array.from({ length: 42 }, (_, i) => ajouterJours(debut, i));
}

export function formaterJour(jour: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  return versDate(jour).toLocaleDateString(locale, { timeZone: "UTC", ...options });
}

export function formaterDateLongue(jour: string, locale: string): string {
  return formaterJour(jour, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function formaterDateCourte(jour: string, locale: string): string {
  return formaterJour(jour, locale, { day: "numeric", month: "short" });
}

export function formaterMois(jour: string, locale: string): string {
  return formaterJour(jour, locale, { month: "long", year: "numeric" });
}

/** Date et heure d'un horodatage ISO, en heure de Douala. */
export function formaterInstant(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, {
    timeZone: FUSEAU,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Numéro du jour dans l'année (pour choisir la pensée du jour). */
export function numeroDuJour(jour: string): number {
  const d = versDate(jour);
  const debut = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - debut) / 86_400_000);
}

/** Nom de fichier horodaté, ex. 2026-12-16_0830. */
export function horodatageFichier(): string {
  return `${aujourdhui()}_${heureLocale().replace(":", "")}`;
}
