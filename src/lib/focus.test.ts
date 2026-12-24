import { test } from "node:test";
import assert from "node:assert/strict";
import { chrono, dureeLisible, lireFocus, secondesEffectives, secondesRestantes, type TempsFocus } from "./focus.ts";

const T0 = Date.parse("2026-12-24T09:00:00Z") / 1000;
const iso = (s: number) => new Date(s * 1000).toISOString().replace(".000", "");
const session = (p: Partial<TempsFocus> = {}): TempsFocus => ({
  debut: iso(T0), fin: null, duree_prevue_min: 25, temps_pause_s: 0, en_pause_depuis: null, ...p,
});

test("focus : le temps vient des horodatages", () => {
  assert.equal(secondesRestantes(session(), T0 + 600), 15 * 60);
  // En pause depuis 10 min : le temps ne bouge plus (veille, app réduite…).
  const p = session({ en_pause_depuis: iso(T0 + 600) });
  assert.equal(secondesEffectives(p, T0 + 600), 600);
  assert.equal(secondesEffectives(p, T0 + 5000), 600);
  // Pauses terminées : soustraites.
  assert.equal(secondesEffectives(session({ temps_pause_s: 240 }), T0 + 840), 600);
  // Écoulé : 0, jamais négatif.
  assert.equal(secondesRestantes(session(), T0 + 99_999), 0);
  // Après la fin, le temps s'arrête à la fin.
  assert.equal(secondesEffectives(session({ fin: iso(T0 + 300) }), T0 + 9000), 300);
  // Horodatage invalide : 0.
  assert.equal(secondesEffectives(session({ debut: "hier" }), T0), 0);
});

test("focus : affichage", () => {
  assert.equal(chrono(25 * 60), "25:00");
  assert.equal(chrono(59), "0:59");
  assert.equal(chrono(3900), "1:05:00");
  assert.equal(dureeLisible(45), "45 min");
  assert.equal(dureeLisible(60), "1 h");
  assert.equal(dureeLisible(75), "1 h 15");
});

test("focus : lecture dans Ctrl K", () => {
  assert.deepEqual(lireFocus("focus 25"), { duree: 25, titre: "" });
  assert.deepEqual(lireFocus("Focus 50 min"), { duree: 50, titre: "" });
  assert.deepEqual(lireFocus("focus Rendre le TP"), { duree: null, titre: "Rendre le TP" });
  assert.deepEqual(lireFocus("focus"), { duree: null, titre: "" });
  assert.equal(lireFocus("focus 0"), null);
  assert.equal(lireFocus("focaliser"), null);
  assert.equal(lireFocus("Préparer le focus"), null);
});
