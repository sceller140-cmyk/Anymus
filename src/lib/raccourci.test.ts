import { test } from "node:test";
import assert from "node:assert/strict";
import { afficherRaccourci, lireFrappe } from "./raccourci.ts";

const frappe = (code: string, key: string, mods: Partial<Record<"ctrlKey" | "shiftKey" | "altKey" | "metaKey", boolean>> = {}) => ({
  code,
  key,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
});

test("une frappe devient un raccourci", () => {
  assert.equal(lireFrappe(frappe("Space", " ", { ctrlKey: true, shiftKey: true })), "Ctrl+Shift+Space");
  assert.equal(lireFrappe(frappe("KeyN", "n", { altKey: true })), "Alt+N");
  assert.equal(lireFrappe(frappe("Digit1", "&", { ctrlKey: true })), "Ctrl+1");
  assert.equal(lireFrappe(frappe("F9", "F9")), "F9");
});

test("frappe incomplète ou sans modificateur refusée", () => {
  assert.equal(lireFrappe(frappe("ControlLeft", "Control", { ctrlKey: true })), null);
  assert.equal(lireFrappe(frappe("KeyA", "a")), null);
  assert.equal(lireFrappe(frappe("Comma", ",", { ctrlKey: true })), null);
});

test("affichage en français", () => {
  assert.equal(afficherRaccourci("Ctrl+Shift+Space"), "Ctrl + Maj + Espace");
});
