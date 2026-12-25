// Logo « Orbite » : un anneau or presque fermé, avec un point au bout.
// Même dessin que l'icône de l'application (src-tauri/icons/source/anymus-icone.svg), sans le fond.
// `dessin` : l'anneau se trace (écran de lancement, étape 11).
export function LogoOrbite({ className, dessin }: { className?: string; dessin?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="orbite-or" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--or-clair)" />
          <stop offset=".55" stopColor="var(--or)" />
          <stop offset="1" stopColor="var(--or-fonce)" />
        </linearGradient>
      </defs>
      <path
        d="M78.6 26.4 A36 36 0 1 0 85 44"
        fill="none"
        stroke="url(#orbite-or)"
        strokeWidth="9"
        strokeLinecap="round"
        pathLength={dessin ? 1 : undefined}
        className={dessin ? "orbite-trait" : undefined}
      />
      <circle cx="82" cy="23" r="7" fill="var(--or-clair)" className={dessin ? "orbite-point" : undefined} />
    </svg>
  );
}
