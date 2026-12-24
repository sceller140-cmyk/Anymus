// Tests du lecteur de la capture rapide. Lancer : npm test
// (lanceur de tests intégré à Node, aucune dépendance ajoutée).
import { test } from "node:test";
import assert from "node:assert/strict";
import { lire, lireAller, finDepuis, nommerJour } from "./capture.ts";

// Référence : jeudi 24 décembre 2026, 10 h (heure du Cameroun).
const ctx = {
  jour: "2026-12-24",
  heure: "10:00",
  objectifs: [
    { id: 7, titre: "Réussir les cours du semestre" },
    { id: 8, titre: "Terminer Anymus" },
  ],
};
const L = (t: string, c = ctx) => lire(t, c);

test("exemple du cahier : titre, vendredi 14 h, urgente, objectif", () => {
  const r = L("Rendre le TP vendredi 14h !urgent #cours");
  assert.equal(r.titre, "Rendre le TP");
  assert.equal(r.jour, "2026-12-25");
  assert.equal(r.heure, "14:00");
  assert.equal(r.priorite, "urgente");
  assert.equal(r.objectifId, 7);
  assert.equal(r.genre, "tache");
});

test("texte simple : tout devient le titre", () => {
  const r = L("Acheter du pain");
  assert.deepEqual([r.titre, r.jour, r.heure, r.duree, r.priorite], ["Acheter du pain", null, null, null, null]);
});

test("aujourd'hui, demain, après-demain", () => {
  assert.equal(L("Sport aujourd'hui").jour, "2026-12-24");
  assert.equal(L("Sport demain").jour, "2026-12-25");
  assert.equal(L("Sport après-demain").jour, "2026-12-26");
  assert.equal(L("Sport apres demain").titre, "Sport");
});

test("jour de la semaine : le prochain de ce nom", () => {
  assert.equal(L("Réunion lundi").jour, "2026-12-28");
  assert.equal(L("Réunion dimanche").jour, "2026-12-27");
  assert.equal(L("Réunion samedi").titre, "Réunion");
});

test("piège : un jour de la semaine qui est aujourd'hui veut dire aujourd'hui", () => {
  assert.equal(L("Appeler jeudi").jour, "2026-12-24");
});

test("« lundi prochain » = le lundi de la semaine suivante", () => {
  assert.equal(L("Réunion lundi prochain").jour, "2026-12-28");
  assert.equal(L("Bilan jeudi prochain").jour, "2026-12-31");
  // Un lundi, « lundi prochain » est dans 7 jours.
  assert.equal(L("Bilan lundi prochain", { ...ctx, jour: "2026-12-28" }).jour, "2027-01-04");
});

test("« le 19 » : ce mois-ci s'il n'est pas passé, sinon le mois suivant", () => {
  assert.equal(L("Payer le loyer le 30").jour, "2026-12-30");
  assert.equal(L("Payer le loyer le 19").jour, "2027-01-19");
  assert.equal(L("Payer le loyer le 19").titre, "Payer le loyer");
});

test("piège : « le 31 » dans un mois de 30 jours passe au mois suivant qui en a 31", () => {
  assert.equal(L("Rapport le 31", { ...ctx, jour: "2026-11-10" }).jour, "2026-12-31");
  assert.equal(L("Rapport le 30", { ...ctx, jour: "2027-02-03" }).jour, "2027-03-30");
});

test("« 19/01 » et « 19/01/2027 »", () => {
  assert.equal(L("Partiel 19/01").jour, "2027-01-19");
  assert.equal(L("Partiel 26/12").jour, "2026-12-26");
  assert.equal(L("Partiel le 19/01/27").jour, "2027-01-19");
  assert.equal(L("Partiel 31/02").jour, null);
});

test("« 19 janvier », « 1er mars », avec ou sans accent", () => {
  assert.equal(L("Partiels 19 janvier").jour, "2027-01-19");
  assert.equal(L("Anniversaire le 1er mars").jour, "2027-03-01");
  assert.equal(L("Voyage 3 février").jour, "2027-02-03");
  assert.equal(L("Voyage 3 fevrier").titre, "Voyage");
  assert.equal(L("Rentrée 29 février").jour, "2028-02-29");
});

test("heures : 14h, 14h30, 14:30, « à 9h »", () => {
  assert.equal(L("Cours 14h").heure, "14:00");
  assert.equal(L("Cours 14h30").heure, "14:30");
  assert.equal(L("Cours 14:30").heure, "14:30");
  const r = L("Dentiste demain à 9h");
  assert.deepEqual([r.titre, r.jour, r.heure], ["Dentiste", "2026-12-25", "09:00"]);
});

test("piège : « 14h » sans date = aujourd'hui si l'heure n'est pas passée, sinon demain", () => {
  assert.equal(L("Appeler Paul 14h").jour, "2026-12-24");
  assert.equal(L("Appeler Paul 9h").jour, "2026-12-25");
  assert.equal(L("Appeler Paul 10h").jour, "2026-12-24");
});

test("durées : 30min, 45 minutes, 1h30, 2h", () => {
  assert.equal(L("Lire 30min").duree, 30);
  assert.equal(L("Lire 45 minutes").duree, 45);
  assert.equal(L("Réviser 1h30").duree, 90);
  assert.equal(L("Réviser 2h").duree, 120);
  assert.equal(L("Réviser 1h30").heure, null);
});

test("heure et durée ensemble", () => {
  const r = L("Réviser demain 15h 1h30");
  assert.deepEqual([r.titre, r.jour, r.heure, r.duree], ["Réviser", "2026-12-25", "15:00", 90]);
  const s = L("Sport à 7h 45min lundi");
  assert.deepEqual([s.titre, s.jour, s.heure, s.duree], ["Sport", "2026-12-28", "07:00", 45]);
});

test("« à 2h » est une heure, pas une durée", () => {
  const r = L("Avion à 2h");
  assert.deepEqual([r.heure, r.duree], ["02:00", null]);
});

test("priorités : !urgent, !haute, !basse ; un mot inconnu reste dans le titre", () => {
  assert.equal(L("Facture !urgent").priorite, "urgente");
  assert.equal(L("Facture !haute").priorite, "elevee");
  assert.equal(L("Facture !basse").priorite, "basse");
  const r = L("Super !bravo");
  assert.deepEqual([r.priorite, r.titre], [null, "Super !bravo"]);
});

test("#mot : l'objectif dont le titre contient ce mot (sans tenir compte des accents)", () => {
  assert.equal(L("Coder l'écran #anymus").objectifId, 8);
  assert.equal(L("Coder #ANYMUS").titre, "Coder");
});

test("#mot sans objectif correspondant : il devient la catégorie", () => {
  const r = L("Courses #Maison");
  assert.deepEqual([r.objectifId, r.categorie, r.titre], [null, "Maison", "Courses"]);
});

test("piège : un titre qui contient un nombre n'est pas une date", () => {
  const r = L("Réviser le chapitre 3");
  assert.deepEqual([r.titre, r.jour, r.heure], ["Réviser le chapitre 3", null, null]);
  assert.equal(L("Lire 2 livres").jour, null);
  assert.equal(L("Exercice 12 page 40").titre, "Exercice 12 page 40");
});

test("piège : un nombre dans le titre et une vraie date", () => {
  const r = L("Réviser le chapitre 3 demain 18h");
  assert.deepEqual([r.titre, r.jour, r.heure], ["Réviser le chapitre 3", "2026-12-25", "18:00"]);
});

test("événements : « rdv » et « événement » en tête", () => {
  const r = L("rdv dentiste vendredi 9h30");
  assert.deepEqual([r.genre, r.titre, r.jour, r.heure], ["evenement", "dentiste", "2026-12-25", "09:30"]);
  assert.equal(L("Événement : Concert samedi").genre, "evenement");
  assert.equal(L("Événement : Concert samedi").titre, "Concert");
  // « rdv » au milieu du titre ne change rien.
  assert.equal(L("Préparer le rdv").genre, "tache");
});

test("étiquettes affichées sous la barre", () => {
  const types = L("Rendre le TP vendredi 14h 30min !urgent #cours").etiquettes.map((e) => e.type);
  assert.deepEqual(types.sort(), ["date", "duree", "heure", "objectif", "priorite"]);
});

test("aller : jour, semaine, cap, réglages", () => {
  assert.equal(lireAller("Semaine"), "semaine");
  assert.equal(lireAller(" réglages "), "parametres");
  assert.equal(lireAller("cap"), "cap");
  assert.equal(lireAller("semaine prochaine"), null);
});

test("nom court des jours", () => {
  assert.equal(nommerJour("2026-12-24", "2026-12-24"), "aujourd'hui");
  assert.equal(nommerJour("2026-12-25", "2026-12-24"), "demain");
  assert.equal(nommerJour("2026-12-28", "2026-12-24"), "lundi");
  assert.equal(nommerJour("2027-01-19", "2026-12-24"), "mardi 19 janv. 2027");
});

test("fin calculée depuis le début et la durée", () => {
  assert.equal(finDepuis("14:00", 90), "15:30");
  assert.equal(finDepuis("23:30", 60), "23:59");
});

test("passage d'année : « demain » le 31 décembre", () => {
  assert.equal(L("Fête demain", { ...ctx, jour: "2026-12-31" }).jour, "2027-01-01");
});
