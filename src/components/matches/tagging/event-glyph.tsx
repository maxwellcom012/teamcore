import { memo } from "react";
import { EVENT_ICONS } from "./event-icons";
import { resolveGlyph } from "./event-renderer";

// Renders a single event's SVG geometry. All coordinates are expressed in
// the same 0-100 space as PitchCanvas so the overlay can share its viewBox.
// The component is memoized so hovering another event doesn't re-render the
// whole set (each glyph only re-renders when its own props change).

export interface EventGlyphProps {
  id: string;
  eventType: string;
  outcome: string;
  xStart: number;
  yStart: number;
  xEnd?: number | null;
  yEnd?: number | null;
  highlighted: boolean;
  faded: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string, opts?: { additive?: boolean }) => void;
}

function arrowHead(x2: number, y2: number, x1: number, y1: number, size = 1.4) {
  // Small, sharp, filled arrowhead — proportional to the line weight.
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const a = size;
  const spread = Math.PI / 9; // narrow, professional head
  const p1x = x2 - a * Math.cos(angle - spread);
  const p1y = y2 - a * Math.sin(angle - spread);
  const p2x = x2 - a * Math.cos(angle + spread);
  const p2y = y2 - a * Math.sin(angle + spread);
  return `M ${x2} ${y2} L ${p1x} ${p1y} L ${p2x} ${p2y} Z`;
}

function EventGlyphInner(props: EventGlyphProps) {
  const {
    id,
    eventType,
    outcome,
    xStart,
    yStart,
    xEnd,
    yEnd,
    highlighted,
    faded,
    onHover,
    onSelect,
  } = props;
  const spec = resolveGlyph(eventType, outcome);
  const opacity = faded ? 0.2 : 1;
  const sw = spec.strokeWidth * (highlighted ? 1.25 : 1);

  const handlers = {
    onMouseEnter: () => onHover(id),
    onMouseLeave: () => onHover(null),
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect(id, { additive: e.ctrlKey || e.metaKey });
    },
    style: { cursor: "pointer" as const, pointerEvents: "auto" as const },
  };

  const hitPad = (
    // Wider invisible hit target for easier clicking on thin lines.
    <g {...handlers} opacity={0}>
      {xEnd != null && yEnd != null ? (
        <line x1={xStart} y1={yStart} x2={xEnd} y2={yEnd} stroke="black" strokeWidth={2.4} />
      ) : (
        <circle cx={xStart} cy={yStart} r={2.4} />
      )}
    </g>
  );

  // Icon-only (single position) events — plain Wyscout-style markers.
  if (spec.kind === "icon" || (xEnd == null && spec.kind !== "marker")) {
    const key = spec.iconKey ?? eventType;
    const icon = EVENT_ICONS[key];
    const scale = highlighted ? 0.115 : 0.095;
    const size = 24 * scale;
    if (!icon) {
      return (
        <g opacity={opacity}>
          <circle cx={xStart} cy={yStart} r={0.7} fill={spec.color} {...handlers} />
        </g>
      );
    }
    return (
      <g opacity={opacity}>
        <g
          transform={`translate(${xStart - size / 2} ${yStart - size / 2}) scale(${scale})`}
          {...handlers}
        >
          <path
            d={icon.d}
            fill={icon.stroke ? "none" : spec.color}
            stroke={icon.stroke ? spec.color : "rgba(0,0,0,0.55)"}
            strokeWidth={icon.stroke ? 1.4 : 0.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
    );
  }

  if (spec.kind === "marker" || xEnd == null || yEnd == null) {
    return (
      <g opacity={opacity}>
        <circle
          cx={xStart}
          cy={yStart}
          r={highlighted ? 1.1 : 0.8}
          fill={spec.color}
          stroke="rgba(0,0,0,0.5)"
          strokeWidth={0.18}
          {...handlers}
        />
      </g>
    );
  }

  const dash =
    spec.kind === "arrow_dashed"
      ? "2 1.2"
      : spec.kind === "arrow_dotted" || spec.kind === "path_thin_dotted"
        ? "0.6 0.8"
        : undefined;

  // Curved arrow via quadratic Bézier — control point offset perpendicular to the line.
  let pathD: string;
  let headTangentX = xStart;
  let headTangentY = yStart;

  if (spec.kind === "arrow_curved") {
    const mx = (xStart + xEnd) / 2;
    const my = (yStart + yEnd) / 2;
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const c = spec.curvature ?? -8;
    const cx = mx + nx * c;
    const cy = my + ny * c;
    pathD = `M ${xStart} ${yStart} Q ${cx} ${cy} ${xEnd} ${yEnd}`;
    headTangentX = cx;
    headTangentY = cy;
  } else {
    pathD = `M ${xStart} ${yStart} L ${xEnd} ${yEnd}`;
    headTangentX = xStart;
    headTangentY = yStart;
  }

  return (
    <g opacity={opacity}>
      {hitPad}
      <path
        d={pathD}
        fill="none"
        stroke={spec.color}
        strokeWidth={sw}
        strokeDasharray={dash}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...handlers}
      />
      <path
        d={arrowHead(xEnd, yEnd, headTangentX, headTangentY, Math.max(1.1, sw * 2.4))}
        fill={spec.color}
        stroke="none"
        {...handlers}
      />
      {/* tiny origin dot instead of a ring */}
      <circle cx={xStart} cy={yStart} r={sw * 0.9} fill={spec.color} pointerEvents="none" />
      {highlighted && (
        <circle
          cx={xStart}
          cy={yStart}
          r={Math.max(1.4, sw * 3)}
          fill="none"
          stroke={spec.color}
          strokeWidth={0.18}
          opacity={0.8}
          pointerEvents="none"
        />
      )}
    </g>
  );
}

export const EventGlyph = memo(EventGlyphInner);
