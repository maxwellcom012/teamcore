// Reusable 0-100 pitch geometry. Extracted from PitchCanvas so every map
// (and future exports) can share the same lines. Pure SVG, no state.

export function MapPitch({ opacity = 0.75 }: { opacity?: number }) {
  return (
    <g opacity={opacity} className="text-white">
      <rect
        x="0.5"
        y="0.5"
        width="99"
        height="99"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <line x1="50" y1="0.5" x2="50" y2="99.5" stroke="currentColor" strokeWidth="0.3" />
      <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.3" />
      <circle cx="50" cy="50" r="0.5" fill="currentColor" />
      <rect
        x="0.5"
        y="21"
        width="16"
        height="58"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <rect
        x="83.5"
        y="21"
        width="16"
        height="58"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <rect
        x="0.5"
        y="36"
        width="6"
        height="28"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <rect
        x="93.5"
        y="36"
        width="6"
        height="28"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <circle cx="11" cy="50" r="0.5" fill="currentColor" />
      <circle cx="89" cy="50" r="0.5" fill="currentColor" />
    </g>
  );
}
