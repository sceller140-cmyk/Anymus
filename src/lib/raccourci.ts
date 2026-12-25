// Raccourci global (étape 11) : lecture d'une frappe au clavier, écriture et affichage.
// Le format enregistré est celui de l'extension de Tauri : « Ctrl+Shift+Space ».

export const RACCOURCI_PAR_DEFAUT = "Ctrl+Shift+Space";

const MODIFICATEURS = ["Control", "Shift", "Alt", "Meta", "OS"];

/** Combinaison tapée (`null` tant qu'il manque la touche, ou sans modificateur hors F1–F12). */
export function lireFrappe(e: { key: string; code: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }): string | null {
  if (MODIFICATEURS.includes(e.key)) return null;
  let touche: string | null = null;
  if (/^Key[A-Z]$/.test(e.code)) touche = e.code.slice(3);
  else if (/^Digit[0-9]$/.test(e.code)) touche = e.code.slice(5);
  else if (/^F([1-9]|1[0-2])$/.test(e.code)) touche = e.code;
  else if (e.code === "Space") touche = "Space";
  if (!touche) return null;
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean) as string[];
  if (!mods.length && !touche.startsWith("F")) return null;
  return [...mods, touche].join("+");
}

/** « Ctrl+Shift+Space » → « Ctrl + Maj + Espace ». */
export function afficherRaccourci(r: string): string {
  const noms: Record<string, string> = { Shift: "Maj", Space: "Espace", Super: "Windows", Ctrl: "Ctrl", Alt: "Alt" };
  return r
    .split("+")
    .map((x) => noms[x] ?? x)
    .join(" + ");
}
