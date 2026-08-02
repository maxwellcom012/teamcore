// Reusable pitch geometry drawn in a 150x100 user-space (matches the
// container aspect so on-screen units stay square — circles stay circular
// and arrows keep their true direction). Pure SVG, no state.
//
// Styling is theme-driven: lines use the --pitch-line tokens so the canvas
// reads as part of the app surface instead of a green cartoon pitch.

const LINE = "var(--pitch-line)";
const SOFT = "var(--pitch-line-soft)";
const W = 0.28;

export function MapPitch({ opacity = 1 }: { opacity?: number }) {
  return (
    <g opacity={opacity} fill="none" strokeWidth={W} stroke={LINE} strokeLinecap="round">
      {/* Outer touchlines */}
      <rect x="0.75" y="0.5" width="148.5" height="99" />
      {/* Halfway line */}
      <line x1="75" y1="0.5" x2="75" y2="99.5" />
      {/* Centre circle + spot */}
      <circle cx="75" cy="50" r="9.15" />
      <circle cx="75" cy="50" r="0.55" fill={LINE} stroke="none" />

      {/* Penalty areas (16.5m) */}
      <rect x="0.75" y="21" width="24" height="58" />
      <rect x="125.25" y="21" width="24" height="58" />
      {/* Six-yard boxes */}
      <rect x="0.75" y="36" width="9" height="28" />
      <rect x="140.25" y="36" width="9" height="28" />
      {/* Penalty spots */}
      <circle cx="16.5" cy="50" r="0.55" fill={LINE} stroke="none" />
      <circle cx="133.5" cy="50" r="0.55" fill={LINE} stroke="none" />
      {/* Penalty arcs (the "D") */}
      <path d="M 24.75 41.2 A 9.15 9.15 0 0 1 24.75 58.8" />
      <path d="M 125.25 41.2 A 9.15 9.15 0 0 0 125.25 58.8" />

      {/* Goals */}
      <rect x="-1.15" y="43.5" width="1.9" height="13" stroke={SOFT} />
      <rect x="149.25" y="43.5" width="1.9" height="13" stroke={SOFT} />

      {/* Corner arcs */}
      <path d="M 0.75 2.3 A 1.8 1.8 0 0 0 2.55 0.5" stroke={SOFT} />
      <path d="M 0.75 97.7 A 1.8 1.8 0 0 1 2.55 99.5" stroke={SOFT} />
      <path d="M 149.25 2.3 A 1.8 1.8 0 0 1 147.45 0.5" stroke={SOFT} />
      <path d="M 149.25 97.7 A 1.8 1.8 0 0 0 147.45 99.5" stroke={SOFT} />

      {/* Thirds — faint tactical guides */}
      <line x1="50" y1="0.5" x2="50" y2="99.5" stroke={SOFT} strokeDasharray="1.4 1.6" />
      <line x1="100" y1="0.5" x2="100" y2="99.5" stroke={SOFT} strokeDasharray="1.4 1.6" />
    </g>
  );
}
