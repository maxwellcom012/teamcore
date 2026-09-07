// Sequence pitch map — draws ONE possession as a single continuous build-up
// path on the shared MapPitch geometry (150×100 landscape user-space).
//
// Coordinates are the raw stored x/y values, mirrored per period only when the
// match orientation verdict requires it — identical to the Visualization Center
// maps. Missing coordinates are skipped, never invented: where two consecutive
// tagged actions have no recorded position in between, the link is drawn thin
// and dashed so the gap in the tagging stays visible instead of looking like a
// pass that was never tagged.

import { useState } from "react";

import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";
import { EVENT_DEF_MAP } from "@/components/matches/tagging/event-definitions";
import { END_REASON_LABEL } from "./sequence-labels";
import type { MatchSequence } from "@/lib/sequences";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const PITCH_W = 150;
const SCALE = PITCH_W / 100;

interface P {
  x: number;
  y: number;
}

/** One position on the build-up path, tied to the action that produced it. */
interface Node {
  key: string;
  eventId: string;
  p: P;
  /** "start" = where the action happened, "end" = where the ball arrived. */
  field: "start" | "end";
}

/** A drawn link. `action` = inside one tagged action, `link` = untagged gap. */
interface Segment {
  key: string;
  eventId: string;
  from: P;
  to: P;
  kind: "action" | "link";
}

function toPitch(
  e: OverlayEvent,
  field: "start" | "end",
  mirrored: boolean,
): P | null {
  const rawX = field === "start" ? e.x_start : e.x_end;
  const rawY = field === "start" ? e.y_start : e.y_end;
  if (rawX == null || rawY == null) return null;
  const x = mirrored ? 100 - rawX : rawX;
  const y = mirrored ? 100 - rawY : rawY;
  return { x: x * SCALE, y };
}

const near = (a: P, b: P) => Math.abs(a.x - b.x) < 0.35 && Math.abs(a.y - b.y) < 0.35;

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
      return "var(--destructive)";
    default:
      return "var(--muted-foreground)";
  }
}

export function SequencePitchMap({
  sequence,
  eventsById,
  mirrored,
  selectedEventId,
  onSelectEvent,
  playerNameOf,
}: {
  sequence: MatchSequence;
  eventsById: Map<string, OverlayEvent>;
  mirrored: boolean;
  selectedEventId?: string | null;
  onSelectEvent?: (id: string) => void;
  playerNameOf?: (playerId: string) => string;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const events = sequence.event_ids
    .map((id) => eventsById.get(id))
    .filter((e): e is OverlayEvent => e != null);

  // Walk the actions in tagged order and build one ordered path.
  const nodes: Node[] = [];
  const segments: Segment[] = [];
  for (const e of events) {
    const own: Node[] = [];
    const from = toPitch(e, "start", mirrored);
    const to = toPitch(e, "end", mirrored);
    if (from) own.push({ key: `${e.id}-start`, eventId: e.id, p: from, field: "start" });
    if (to && (!from || !near(from, to))) {
      own.push({ key: `${e.id}-end`, eventId: e.id, p: to, field: "end" });
    }
    if (own.length === 0) continue;

    const prev = nodes[nodes.length - 1];
    if (prev && !near(prev.p, own[0]!.p)) {
      segments.push({
        key: `link-${prev.key}-${own[0]!.key}`,
        eventId: e.id,
        from: prev.p,
        to: own[0]!.p,
        kind: "link",
      });
    }
    if (own.length === 2) {
      segments.push({
        key: `act-${e.id}`,
        eventId: e.id,
        from: own[0]!.p,
        to: own[1]!.p,
        kind: "action",
      });
    }
    for (const n of own) {
      if (!prev || !near(prev.p, n.p) || nodes[nodes.length - 1]!.p !== n.p) nodes.push(n);
    }
  }

  const first = nodes[0]?.p ?? null;
  const last = nodes.length > 1 ? nodes[nodes.length - 1]!.p : null;
  const endLabel = END_REASON_LABEL[sequence.end_reason] ?? sequence.end_reason;
  const endColor = endTone(sequence.end_reason);

  const hovered = hoveredKey ? nodes.find((n) => n.key === hoveredKey) : null;
  const hoveredEvent = hovered ? eventsById.get(hovered.eventId) : null;

  const describe = (e: OverlayEvent) => {
    const label = EVENT_DEF_MAP[e.event_type]?.label ?? e.event_type.replace(/_/g, " ");
    const outcome = e.outcome ? e.outcome.replace(/_/g, " ") : "Not tagged";
    const who = e.player_id ? (playerNameOf?.(e.player_id) ?? null) : null;
    const time = e.minute == null ? "—" : `${e.minute}'`;
    return { label, outcome, who, time };
  };

  return (
    <div
      className="relative w-full rounded-lg border p-1"
      style={{
        background:
          "radial-gradient(120% 100% at 50% 0%, var(--pitch-surface-2) 0%, var(--pitch-surface) 62%, var(--pitch-surface) 100%)",
      }}
    >
      <svg viewBox="-2 -2 154 104" className="w-full" role="img" aria-label="Sequence build-up path">
        <defs>
          <marker
            id="seq-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--primary)" />
          </marker>
        </defs>
        <MapPitch />

        {segments.map((s) => {
          const dim = selectedEventId && selectedEventId !== s.eventId;
          return (
            <line
              key={s.key}
              x1={s.from.x}
              y1={s.from.y}
              x2={s.to.x}
              y2={s.to.y}
              stroke="var(--primary)"
              strokeWidth={s.kind === "action" ? 0.75 : 0.4}
              strokeDasharray={s.kind === "link" ? "1.4 1.4" : undefined}
              strokeLinecap="round"
              markerEnd={s.kind === "action" ? "url(#seq-arrow)" : undefined}
              opacity={dim ? 0.2 : s.kind === "action" ? 0.9 : 0.5}
            />
          );
        })}

        {nodes.map((n) => {
          const dim = selectedEventId && selectedEventId !== n.eventId;
          const active = selectedEventId === n.eventId || hoveredKey === n.key;
          return (
            <circle
              key={n.key}
              cx={n.p.x}
              cy={n.p.y}
              r={active ? 1.7 : n.field === "start" ? 1.2 : 0.95}
              fill="var(--primary)"
              stroke="var(--background)"
              strokeWidth={0.35}
              opacity={dim ? 0.35 : 1}
              className={onSelectEvent ? "cursor-pointer" : undefined}
              onMouseEnter={() => setHoveredKey(n.key)}
              onMouseLeave={() => setHoveredKey((k) => (k === n.key ? null : k))}
              onClick={onSelectEvent ? () => onSelectEvent(n.eventId) : undefined}
            />
          );
        })}

        {first && (
          <circle
            cx={first.x}
            cy={first.y}
            r={2.4}
            fill="none"
            stroke="var(--chart-2, hsl(160 60% 45%))"
            strokeWidth={0.7}
          />
        )}
        {last && (
          <>
            <circle cx={last.x} cy={last.y} r={2.6} fill="none" stroke={endColor} strokeWidth={0.8} />
            <text
              x={last.x}
              y={last.y - 3.6}
              textAnchor="middle"
              fill={endColor}
              style={{ fontSize: 3.2, fontWeight: 600 }}
            >
              {endLabel}
            </text>
          </>
        )}
      </svg>

      {nodes.length < 2 && (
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
                <div className="font-semibold">{d.label}</div>
                <div className="text-muted-foreground">Outcome: {d.outcome}</div>
                {d.who ? <div className="text-muted-foreground">{d.who}</div> : null}
                <div className="text-muted-foreground">Minute: {d.time}</div>
              </div>
            );
          })()}
        </div>
      )}

      <div className="absolute bottom-1.5 left-2 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border border-emerald-500" /> Start
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border border-red-500" /> End
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0 w-3 border-t border-dashed border-current" /> Untagged gap
        </span>
      </div>
    </div>
  );
}
