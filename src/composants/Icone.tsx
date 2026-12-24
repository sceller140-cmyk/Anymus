// Icônes minimalistes (traits fins), dessinées en SVG pour éviter une dépendance.
const CHEMINS: Record<string, string> = {
  accueil: "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10",
  taches: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z",
  agenda: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  objectifs: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7a5 5 0 100 10 5 5 0 000-10zM12 11a1 1 0 100 2 1 1 0 000-2z",
  habitudes: "M5 12l4 4L19 6",
  focus: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2",
  budget: "M3 7h18v12H3zM3 11h18M7 15h3",
  statistiques: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  parametres:
    "M12 9a3 3 0 100 6 3 3 0 000-6zM19 12a7 7 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 00-2-1.2L14 3h-4l-.5 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 002 1.2L10 21h4l.5-2.6a7 7 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  plus: "M12 5v14M5 12h14",
  gauche: "M15 6l-6 6 6 6",
  droite: "M9 6l6 6-6 6",
  coche: "M5 12l5 5L20 7",
  corbeille: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  crayon: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  loupe: "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4 4",
};

export function Icone({ nom, taille = 18 }: { nom: keyof typeof CHEMINS | string; taille?: number }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={CHEMINS[nom] ?? ""} />
    </svg>
  );
}
