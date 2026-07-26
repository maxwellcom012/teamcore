// Reusable pitch geometry drawn in a 150x100 user-space (matches the
// 3:2 container aspect so on-screen units are square — circles stay
// circular and arrows keep their true direction). Pure SVG, no state.

export function MapPitch({ opacity = 0.75 }: { opacity?: number }) {
  return (
    <g opacity={opacity} className="text-white">
      {/* Outer touchlines */}
      <rect
        x="0.75"
        y="0.5"
        width="148.5"
        height="99"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      {/* Halfway line */}
      <line x1="75" y1="0.5" x2="75" y2="99.5" stroke="currentColor" strokeWidth="0.3" />
      {/* Centre circle + spot */}
      <circle cx="75" cy="50" r="9.15" fill="none" stroke="currentColor" strokeWidth="0.3" />
      <circle cx="75" cy="50" r="0.5" fill="currentColor" />
      {/* Penalty areas (16.5m ≈ 15.7 in normalized pitch length) */}
      <rect
        x="0.75"
        y="21"
        width="24"
        height="58"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <rect
        x="125.25"
        y="21"
        width="24"
        height="58"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      {/* Six-yard boxes */}
      <rect
        x="0.75"
        y="36"
        width="9"
        height="28"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <rect
        x="140.25"
        y="36"
        width="9"
        height="28"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      {/* Penalty spots */}
      <circle cx="16.5" cy="50" r="0.5" fill="currentColor" />
      <circle cx="133.5" cy="50" r="0.5" fill="currentColor" />
    </g>
  );
}
