// Direction-of-play arrow drawn above the pitch. Static — the map plugin
// decides whether to render it (e.g. Pass Map yes, Set Pieces map no).
// On upright (cropped) framings the marker is re-drawn in screen space so the
// arrow points up the screen and its label stays horizontal.

import { useMapViewport } from "../map-viewport";
import { isPortraitRect } from "../pitch-frames";

export function DirectionLayer({
  label = "Attacking direction",
  color = "rgba(255,255,255,0.7)",
}: {
  label?: string;
  color?: string;
}) {
  const { view, base } = useMapViewport();
  const portrait = isPortraitRect(base);

  if (portrait) {
    // Screen space is view.h wide by view.w tall; this matrix is the inverse of
    // the stage rotation, so children below use plain screen coordinates.
    const inverse = `matrix(0 1 -1 0 ${view.x + view.w} ${view.y})`;
    const w = view.h;
    const h = view.w;
    return (
      <g transform={inverse}>
        <path
          d={`M ${w / 2} ${h * 0.13} L ${w / 2} ${h * 0.04} M ${w / 2 - 1.6} ${h * 0.06} L ${w / 2} ${h * 0.04} L ${w / 2 + 1.6} ${h * 0.06}`}
          stroke={color}
          strokeWidth={0.4}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x={w / 2} y={h * 0.165} textAnchor="middle" fontSize="2.2" fill={color}>
          {label}
        </text>
      </g>
    );
  }

  return (
    <g>
      <path
        d="M 51 4 L 99 4 M 94.5 2.6 L 99 4 L 94.5 5.4"
        stroke={color}
        strokeWidth={0.4}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x="75" y="3.4" textAnchor="middle" fontSize="2.2" fill={color}>
        {label}
      </text>
    </g>
  );
}
