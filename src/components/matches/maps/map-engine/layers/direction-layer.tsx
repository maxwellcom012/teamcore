// Direction-of-play arrow drawn above the pitch. Static — the map plugin
// decides whether to render it (e.g. Pass Map yes, Set Pieces map no).

export function DirectionLayer({
  label = "Attacking direction",
  color = "rgba(255,255,255,0.7)",
}: {
  label?: string;
  color?: string;
}) {
  return (
    <g>
      <path
        d="M 34 4 L 66 4 M 63 2.6 L 66 4 L 63 5.4"
        stroke={color}
        strokeWidth={0.4}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x="50" y="3.4" textAnchor="middle" fontSize="2.2" fill={color}>
        {label}
      </text>
    </g>
  );
}
