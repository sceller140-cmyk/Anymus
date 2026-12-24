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

import { bezier, courbeStandard } from "./mouvement.ts";
test("mouvement : la courbe démarre doucement, accélère, puis ralentit", () => {
  assert.equal(courbeStandard(0), 0);
  assert.equal(courbeStandard(1), 1);
  const lin = bezier(0, 0, 1, 1);
  assert.ok(Math.abs(lin(0.37) - 0.37) < 1e-4);
  // Vitesse : faible au début, forte au milieu, faible à la fin.
  const v = (a: number, b: number) => (courbeStandard(b) - courbeStandard(a)) / (b - a);
  assert.ok(v(0, 0.05) < v(0.2, 0.3));
  assert.ok(v(0.9, 1) < v(0.2, 0.3));
  // Toujours croissante.
  let avant = 0;
  for (let i = 1; i <= 100; i++) { const c = courbeStandard(i / 100); assert.ok(c >= avant); avant = c; }
});
