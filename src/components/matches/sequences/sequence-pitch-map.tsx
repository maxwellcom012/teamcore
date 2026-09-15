// Sequence pitch map — draws ONE possession as a single continuous tactical
// path on the shared MapPitch geometry (150×100 landscape user-space).
//
// Presentation only (Phase 7.5). Coordinates are the raw stored values,
// mirrored per period with the same verdict the Visualization Center maps use.
// Nothing is interpolated: where two consecutive tagged positions are further
// apart than the stated join tolerance, the link is drawn faint and dashed and
// reported as a tagged gap instead of pretending to be a real path.

import { useState } from "react";

import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { isCarryEvent } from "@/lib/matches/sequence-tagging-chain";

import { END_REASON_LABEL } from "./sequence-labels";
import {
  buildSequencePath,
  PATH_JOIN_TOLERANCE,
  type NodeEmphasis,
  type PathEvent,
  type SequencePathSegment,
} from "./sequence-path";
import {
  ORDER_CONFIDENCE_HELP,
  ORDER_CONFIDENCE_LABEL,
  type MatchSequence,
} from "@/lib/sequences";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const SCALE = 150 / 100;

function endTone(reason: MatchSequence["end_reason"]): string {
  switch (reason) {
    case "goal":
      return "var(--chart-2, hsl(150 65% 45%))";
    case "shot":
    case "penalty":
      return "var(--primary)";
    case "turnover_lost":
    case "foul_committed":
    case "offside":
    case "corner_conceded":
      return "var(--destructive)";
    default:
      return "var(--muted-foreground)";
  }
}

const EMPHASIS_LABEL: Record<NodeEmphasis, string> = {
  sequence_start: "Sequence start",
  final_third_entry: "Final-third entry",
  box_entry: "Box entry",
  shot: "Shot",
  goal: "Goal",
  terminal: "Final action",
};

/** Marker radius / ring, driven only by tactical importance. */
function markerLook(emphasis: NodeEmphasis[], endColor: string) {
  if (emphasis.includes("goal")) return { r: 2.3, ring: "var(--chart-2, hsl(150 65% 45%))" };
  if (emphasis.includes("shot")) return { r: 2.1, ring: "var(--primary)" };
  if (emphasis.includes("box_entry")) return { r: 2.0, ring: "hsl(35 92% 55%)" };
  if (emphasis.includes("final_third_entry")) return { r: 1.9, ring: "hsl(45 90% 55%)" };
  if (emphasis.includes("sequence_start")) return { r: 1.9, ring: "hsl(160 60% 45%)" };
  if (emphasis.includes("terminal")) return { r: 2.0, ring: endColor };
  return { r: 1.45, ring: null as string | null };
}

function segmentStyle(kind: SequencePathSegment["kind"], carry = false) {
  if (kind === "gap") {
    return { width: 0.3, dash: "1.2 1.6", opacity: 0.4 };
  }
  if (kind === "join") {
    return { width: 0.55, dash: undefined, opacity: 0.75 };
  }
  // A carry is the ball travelling at one player's feet — drawn dotted so it
  // reads differently from a pass, exactly like the printed tactical charts.
  if (carry) return { width: 0.7, dash: "0.9 1.1", opacity: 0.95 };
  return { width: 0.8, dash: undefined, opacity: 0.95 };
}


export function SequencePitchMap({
  sequence,
  events,
  mirrored,
  selectedEventId,
  onSelectEvent,
  onPlayEvent,
  playerNameOf,
  joinTolerance = PATH_JOIN_TOLERANCE,
}: {
  sequence: MatchSequence;
  events: OverlayEvent[];
  mirrored: boolean;
  selectedEventId?: string | null;
  onSelectEvent?: (id: string) => void;
  onPlayEvent?: (event: OverlayEvent) => void;
  playerNameOf?: (playerId: string) => string;
  joinTolerance?: number;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoveredGap, setHoveredGap] = useState<string | null>(null);

  const path = buildSequencePath({
    events: events as unknown as PathEvent[],
    mirrored,
    joinTolerance,
  });
  const eventById = new Map(events.map((e) => [e.id, e]));

  const sx = (v: number) => v * SCALE;
  const endLabel = END_REASON_LABEL[sequence.end_reason] ?? sequence.end_reason;
  const endColor = endTone(sequence.end_reason);

  const hovered = hoveredKey ? path.nodes.find((n) => n.key === hoveredKey) : null;
  const hoveredEvent = hovered ? eventById.get(hovered.eventId) : null;
  const hoveredGapSeg = hoveredGap
    ? path.segments.find((s) => s.key === hoveredGap && s.kind === "gap")
    : null;

  const describe = (e: OverlayEvent) => ({
    label: EVENT_DEF_MAP[e.event_type]?.label ?? e.event_type.replace(/_/g, " "),
    outcome: e.outcome ? e.outcome.replace(/_/g, " ") : "Not tagged",
    who: e.player_id ? (playerNameOf?.(e.player_id) ?? null) : null,
    time: e.minute == null ? "—" : `${e.minute}'`,
  });
  const firstEvent = events[0] ?? null;
  const lastEvent = events.at(-1) ?? null;
  const firstDescription = firstEvent ? describe(firstEvent) : null;
  const lastDescription = lastEvent ? describe(lastEvent) : null;

  return (
    <div
      className="@container relative w-full rounded-lg border p-1"
      style={{
        background:
          "radial-gradient(120% 100% at 50% 0%, var(--pitch-surface-2) 0%, var(--pitch-surface) 62%, var(--pitch-surface) 100%)",
      }}
    >
      <div className="@md:grid @md:grid-cols-[minmax(74px,0.17fr)_minmax(0,1fr)_minmax(78px,0.18fr)] @md:items-center @md:gap-2">
        <aside className="hidden min-w-0 border-r px-2 @md:block" aria-label="Sequence start details">
          <p className="text-[9px] font-semibold uppercase text-muted-foreground">Start</p>
          <p className="mt-1 truncate text-[11px] font-semibold text-foreground">
            {firstDescription?.label ?? "Unknown action"}
          </p>
          <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-muted-foreground">
            {firstDescription?.who ?? "Player not tagged"}
          </p>
          <p className="mt-2 font-mono text-[10px] text-primary">{firstDescription?.time ?? "—"}</p>
        </aside>

        <svg
          viewBox="-3 -3 156 112"
          className="mx-auto block max-h-[min(40vh,300px)] w-full"
          role="img"
          aria-label="Continuous sequence path"
          data-testid="sequence-path-map"
        >
        <defs>
          <marker
            id="seq-dir"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="3.4"
            markerHeight="3.4"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 7 5 L 0 8.5" fill="none" stroke="var(--primary)" strokeWidth={1.6} />
          </marker>
        </defs>
        <MapPitch />

        {/* One continuous path, drawn segment by segment so tagged gaps stay honest. */}
        {path.segments.map((s) => {
          const carry =
            s.kind === "action" && isCarryEvent(eventById.get(s.eventId)?.event_type ?? "");
          const st = segmentStyle(s.kind, carry);
          const dim = selectedEventId != null && selectedEventId !== s.eventId;

          return (
            <g key={s.key}>
              <line
                x1={sx(s.from.x)}
                y1={s.from.y}
                x2={sx(s.to.x)}
                y2={s.to.y}
                stroke={s.kind === "gap" ? "var(--muted-foreground)" : "var(--primary)"}
                strokeWidth={st.width}
                strokeDasharray={st.dash}
                strokeLinecap="round"
                markerEnd={s.arrow ? "url(#seq-dir)" : undefined}
                opacity={dim ? st.opacity * 0.3 : st.opacity}
                data-testid={`seq-segment-${s.kind}`}
              />
              {s.kind === "gap" && (
                <line
                  x1={sx(s.from.x)}
                  y1={s.from.y}
                  x2={sx(s.to.x)}
                  y2={s.to.y}
                  stroke="transparent"
                  strokeWidth={3}
                  onMouseEnter={() => setHoveredGap(s.key)}
                  onMouseLeave={() => setHoveredGap((k) => (k === s.key ? null : k))}
                />
              )}
            </g>
          );
        })}

        {/* Numbered event markers. */}
        {path.nodes.map((n) => {
          if (n.role === "end" && n.emphasis.length === 0) {
            // Ball-arrival point inside one action: a small dot, not a numbered
            // marker, so the path reads as one journey.
            return (
              <circle
                key={n.key}
                cx={sx(n.p.x)}
                cy={n.p.y}
                r={0.6}
                fill="var(--primary)"
                opacity={selectedEventId != null && selectedEventId !== n.eventId ? 0.3 : 0.7}
              />
            );
          }
          const look = markerLook(n.emphasis, endColor);
          const dim = selectedEventId != null && selectedEventId !== n.eventId;
          const active = selectedEventId === n.eventId || hoveredKey === n.key;
          return (
            <g
              key={n.key}
              opacity={dim ? 0.4 : 1}
              className={onSelectEvent ? "cursor-pointer" : undefined}
              onMouseEnter={() => setHoveredKey(n.key)}
              onMouseLeave={() => setHoveredKey((k) => (k === n.key ? null : k))}
              onClick={() => {
                onSelectEvent?.(n.eventId);
                const ev = eventById.get(n.eventId);
                if (ev) onPlayEvent?.(ev);
              }}
              role={onSelectEvent ? "button" : undefined}
              aria-label={`Event ${n.order}`}
              data-testid={`seq-marker-${n.order}`}
            >
              {look.ring && (
                <circle
                  cx={sx(n.p.x)}
                  cy={n.p.y}
                  r={look.r + 1.1}
                  fill="none"
                  stroke={look.ring}
                  strokeWidth={0.55}
                />
              )}
              <circle
                cx={sx(n.p.x)}
                cy={n.p.y}
                r={active ? look.r + 0.35 : look.r}
                fill="var(--primary)"
                stroke="var(--background)"
                strokeWidth={0.35}
              />
              <text
                x={sx(n.p.x)}
                y={n.p.y + 0.75}
                textAnchor="middle"
                fill="var(--primary-foreground)"
                style={{ fontSize: 1.9, fontWeight: 700, pointerEvents: "none" }}
              >
                {n.order}
              </text>
            </g>
          );
        })}

        {/* Terminal label — the tactical outcome of the whole chain. */}
        {path.terminal && (
          <text
            x={sx(path.terminal.p.x)}
            y={path.terminal.p.y - 4.2}
            textAnchor="middle"
            fill={endColor}
            style={{ fontSize: 3.2, fontWeight: 600 }}
          >
            {endLabel}
          </text>
        )}
        </svg>

        <aside className="hidden min-w-0 border-l px-2 @md:block" aria-label="Sequence outcome details">
          <p className="text-[9px] font-semibold uppercase text-muted-foreground">Outcome</p>
          <p className="mt-1 line-clamp-2 text-[11px] font-semibold leading-4 text-foreground">
            {endLabel}
          </p>
          <p className="mt-1 truncate text-[10px] text-muted-foreground">
            {lastDescription?.label ?? "Unknown action"}
          </p>
          <dl className="mt-2 space-y-1 font-mono text-[9px] text-muted-foreground">
            <div className="flex justify-between gap-1"><dt>Actions</dt><dd>{sequence.event_count}</dd></div>
            <div className="flex justify-between gap-1"><dt>Passes</dt><dd>{sequence.metrics.completedPasses}/{sequence.metrics.passes}</dd></div>
            <div className="flex justify-between gap-1"><dt>Video</dt><dd>{sequence.video.eventsWithTiming}/{sequence.video.totalEvents}</dd></div>
          </dl>
        </aside>
      </div>

      {path.nodes.length < 2 && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 text-center text-[11px] text-muted-foreground">
          Not enough tagged positions in this possession to draw the build-up path.
        </div>
      )}

      {hovered && hoveredEvent && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-md border bg-background/95 px-2.5 py-1.5 text-[10px] shadow-sm">
          {(() => {
            const d = describe(hoveredEvent);
            return (
              <div className="flex flex-col gap-0.5">
                <div className="font-semibold">
                  {hovered.order}. {d.label}
                </div>
                <div className="text-muted-foreground">Outcome: {d.outcome}</div>
                {d.who ? <div className="text-muted-foreground">{d.who}</div> : null}
                <div className="text-muted-foreground">Minute: {d.time}</div>
                {hovered.emphasis
                  .filter((k) => k !== "terminal" || hovered.emphasis.length === 1)
                  .map((k) => (
                    <div key={k} className="font-medium text-primary">
                      {EMPHASIS_LABEL[k]}
                    </div>
                  ))}
              </div>
            );
          })()}
        </div>
      )}

      {hoveredGapSeg && (
        <div className="pointer-events-none absolute right-2 top-2 rounded-md border bg-background/95 px-2.5 py-1.5 text-[10px] shadow-sm">
          <div className="font-semibold">Tagged gap</div>
          <div className="text-muted-foreground">
            {Math.round(hoveredGapSeg.distance)} units between two tagged positions — no action was
            tagged in between, so no path is drawn.
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-2 pb-1 pt-0.5 text-[9px] leading-4 text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block h-0 w-3 border-t-2 border-primary" /> Pass
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0 w-3 border-t-2 border-dotted border-primary" /> Carry
        </span>

        <span className="flex items-center gap-1">
          <span className="inline-block h-0 w-3 border-t border-dashed border-current" /> Tagged gap
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border border-emerald-500" /> Start
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border border-amber-400" /> Final third
          / box entry
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ border: `1px solid ${endColor}` }} />{" "}
          {endLabel}
        </span>
        <span
          className="font-medium"
          title={ORDER_CONFIDENCE_HELP[sequence.order.confidence]}
          data-testid="map-order-confidence"
        >
          {ORDER_CONFIDENCE_LABEL[sequence.order.confidence]}
        </span>
        <span className="hidden @2xl:inline">
          Positions join when within {joinTolerance} units (~{joinTolerance}% of pitch length)
          {path.gapCount > 0 ? ` · ${path.gapCount} tagged gap${path.gapCount > 1 ? "s" : ""}` : ""}
          {path.eventsWithoutPosition > 0
            ? ` · ${path.eventsWithoutPosition} event${path.eventsWithoutPosition > 1 ? "s" : ""} without coordinates`
            : ""}
        </span>
      </div>
    </div>
  );
}
