import { test } from "node:test";
import assert from "node:assert/strict";
import { glisse, lundiDeLaRevue, momentDeLaRevue } from "./bilan.ts";

// Dimanche 27 décembre 2026, lundi 28 décembre 2026.
test("la revue est proposée du dimanche 17 h au lundi midi", () => {
  assert.equal(momentDeLaRevue("2026-12-27", 16), false);
  assert.equal(momentDeLaRevue("2026-12-27", 17), true);
  assert.equal(momentDeLaRevue("2026-12-28", 11), true);
  assert.equal(momentDeLaRevue("2026-12-28", 12), false);
  assert.equal(momentDeLaRevue("2026-12-25", 18), false); // vendredi
});

test("la revue prépare la semaine qui vient", () => {
  assert.equal(lundiDeLaRevue("2026-12-27", 18), "2026-12-28"); // dimanche soir : lundi suivant
  assert.equal(lundiDeLaRevue("2026-12-28", 9), "2026-12-28"); // lundi matin : ce lundi
  assert.equal(lundiDeLaRevue("2026-12-28", 14), "2027-01-04"); // lundi après-midi : la suivante
  assert.equal(lundiDeLaRevue("2026-12-24", 10), "2026-12-28"); // en semaine : la suivante
});

test("une tâche glisse si elle est en retard ou reportée deux fois", () => {
  const base = { statut: "a_faire", nb_reports: 0, echeance: null, jour_planifie: null };
  const jour = "2026-12-25";
  assert.equal(glisse(base, jour), false);
  assert.equal(glisse({ ...base, nb_reports: 1 }, jour), false);
  assert.equal(glisse({ ...base, nb_reports: 2 }, jour), true);
  assert.equal(glisse({ ...base, echeance: "2026-12-24" }, jour), true);
  assert.equal(glisse({ ...base, jour_planifie: "2026-12-20" }, jour), true);
  assert.equal(glisse({ ...base, jour_planifie: "2026-12-25" }, jour), false);
  assert.equal(glisse({ ...base, statut: "termine", nb_reports: 5 }, jour), false);
});
