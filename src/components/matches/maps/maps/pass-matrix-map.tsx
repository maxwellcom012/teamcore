// Pass Matrix — player-to-player passing grid for our own team, in the shape
// analysts know from Wyscout / Hudl / StatsPerform: rows are the passer,
// columns are the receiver, each cell is shaded by passing volume, with
// per-player totals (played / received) and pass accuracy down the side.
//
// Definitions are NOT redeclared here:
//   * what counts as a pass   -> PASS_EVENT_TYPES / isPassEvent (action-taxonomy)
//   * what counts as complete -> isSuccessOutcome (outcome-classification)
//   * accuracy denominators   -> ratioTotals (action-taxonomy), so undecided
//     passes are reported, never guessed.
// Receiver identity is read only from the tagged `related_player_id` — a
// combination is never inferred. Presentation only: it aggregates the events
// the engine already filtered and stores nothing.

import { registerMap } from "../map-engine/map-registry";
import { useLayerContext } from "../map-engine/layers";
import { useMapChoice, useMapOption } from "../map-engine/map-options";
import { CATEGORY_COLOR } from "@/components/matches/tagging/event-colors";
import { PASS_EVENT_TYPES, isPassEvent, ratioTotals } from "@/lib/matches/action-taxonomy";
import { isSuccessOutcome } from "@/lib/matches/outcome-classification";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

// Drawing space matches the pitch user space (150 × 100) so the matrix uses
// the same zoom / export pipeline as every other visualization.
const STAGE_W = 150;
const STAGE_H = 100;
const PAD_L = 30; // row header (shirt + name)
const PAD_T = 13; // column header (shirt numbers)
const PAD_R = 20; // totals column
const PAD_B = 9; // received-totals row

/** Football-style short name: last name, falling back to the full name. */
function shortName(full: string | undefined): string {
  if (!full) return "Unknown";
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Unknown";
  return parts.length === 1 ? parts[0] : parts[parts.length - 1];
}

interface Row {
  id: string;
  jersey: number | null;
  name: string;
}

function PassMatrix() {
  const { events, roster } = useLayerContext();
  const minPasses = useMapOption("minPasses", 1);
  const basis = useMapChoice("basis", "completed"); // completed | attempts

  const passes = events.filter((e) => e.side !== "opponent" && isPassEvent(e));
  const counted = basis === "attempts" ? passes : passes.filter(isSuccessOutcome);

  // Combinations only exist where BOTH ends were tagged.
  const linked = counted.filter(
    (e) => e.player_id && e.related_player_id && e.player_id !== e.related_player_id,
  );

  const cell = new Map<string, number>();
  const played = new Map<string, number>();
  const received = new Map<string, number>();
  for (const e of linked) {
    const a = e.player_id!;
    const b = e.related_player_id!;
    const key = `${a}|${b}`;
    cell.set(key, (cell.get(key) ?? 0) + 1);
    played.set(a, (played.get(a) ?? 0) + 1);
    received.set(b, (received.get(b) ?? 0) + 1);
  }

  const ids = [...new Set([...played.keys(), ...received.keys()])];
  const players: Row[] = ids
    .map((id) => {
      const p = roster.get(id);
      return { id, jersey: p?.jersey_number ?? null, name: shortName(p?.full_name) };
    })
    .sort((a, b) => {
      if (a.jersey != null && b.jersey != null) return a.jersey - b.jersey;
      if (a.jersey != null) return -1;
      if (b.jersey != null) return 1;
      return a.name.localeCompare(b.name);
    });

  // Per-player pass accuracy from ALL their tagged passes (shared accounting),
  // so the side column stays comparable with every other module.
  const accuracy = new Map<string, number | null>();
  for (const p of players) {
    const own = passes.filter((e) => e.player_id === p.id);
    accuracy.set(p.id, ratioTotals(own).accuracy);
  }

  const untagged = counted.length - linked.length;

  if (players.length === 0) {
    return (
      <g pointerEvents="none">
        <rect x={-2} y={-2} width={STAGE_W + 4} height={STAGE_H + 4} fill="var(--pitch-surface)" />
        <text
          x={STAGE_W / 2}
          y={STAGE_H / 2 - 2}
          fontSize={4}
          fontWeight={700}
          textAnchor="middle"
          className="fill-foreground"
        >
          No passing combinations tagged
        </text>
        <text
          x={STAGE_W / 2}
          y={STAGE_H / 2 + 4}
          fontSize={2.8}
          textAnchor="middle"
          className="fill-muted-foreground"
        >
          A cell needs both the passer and the receiver tagged on the pass.
        </text>
      </g>
    );
  }

  const n = players.length;
  const gridW = STAGE_W - PAD_L - PAD_R;
  const gridH = STAGE_H - PAD_T - PAD_B;
  const cw = gridW / n;
  const ch = gridH / n;
  const maxCell = Math.max(1, ...[...cell.values()]);
  const maxPlayed = Math.max(1, ...[...played.values()]);

  const fs = Math.max(1.6, Math.min(3, Math.min(cw, ch) * 0.5));
  const headFs = Math.max(1.6, Math.min(2.8, cw * 0.62));
  const rowFs = Math.max(1.7, Math.min(2.9, ch * 0.62));

  const cx = (i: number) => PAD_L + i * cw + cw / 2;
  const cy = (i: number) => PAD_T + i * ch + ch / 2;

  return (
    <g pointerEvents="none">
      {/* Opaque backdrop — the matrix is a table, not a pitch overlay. */}
      <rect x={-2} y={-2} width={STAGE_W + 4} height={STAGE_H + 4} fill="var(--pitch-surface)" />

      {/* Titles */}
      <text x={PAD_L} y={4.4} fontSize={2.7} fontWeight={700} className="fill-muted-foreground">
        RECEIVER →
      </text>
      <text
        x={2.6}
        y={PAD_T + gridH / 2}
        fontSize={2.7}
        fontWeight={700}
        className="fill-muted-foreground"
        transform={`rotate(-90 2.6 ${PAD_T + gridH / 2})`}
        textAnchor="middle"
      >
        PASSER →
      </text>

      {/* Column headers: shirt numbers */}
      {players.map((p, j) => (
        <text
          key={`ch-${p.id}`}
          x={cx(j)}
          y={PAD_T - 2.2}
          fontSize={headFs}
          fontWeight={700}
          textAnchor="middle"
          className="fill-foreground"
        >
          {p.jersey ?? "–"}
        </text>
      ))}

      {/* Row headers: shirt + short name */}
      {players.map((p, i) => (
        <g key={`rh-${p.id}`}>
          <text
            x={PAD_L - 2}
            y={cy(i)}
            fontSize={rowFs}
            fontWeight={600}
            textAnchor="end"
            dominantBaseline="central"
            className="fill-foreground"
          >
            {(p.jersey != null ? `${p.jersey} ` : "") + p.name}
          </text>
        </g>
      ))}

      {/* Cells */}
      {players.map((from, i) =>
        players.map((to, j) => {
          const v = i === j ? 0 : (cell.get(`${from.id}|${to.id}`) ?? 0);
          const shown = v >= minPasses ? v : 0;
          const share = shown / maxCell;
          const diagonal = i === j;
          return (
            <g key={`c-${from.id}-${to.id}`}>
              <rect
                x={PAD_L + j * cw + 0.18}
                y={PAD_T + i * ch + 0.18}
                width={cw - 0.36}
                height={ch - 0.36}
                rx={0.5}
                fill={diagonal ? "var(--pitch-line-soft)" : CATEGORY_COLOR.passing}
                opacity={diagonal ? 0.12 : shown === 0 ? 0.05 : 0.14 + share * 0.72}
              />
              {shown > 0 && (
                <text
                  x={cx(j)}
                  y={cy(i)}
                  fontSize={fs}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={share > 0.55 ? "fill-background" : "fill-foreground"}
                >
                  {shown}
                </text>
              )}
            </g>
          );
        }),
      )}

      {/* Totals column: passes played to team-mates + overall accuracy */}
      <text
        x={STAGE_W - PAD_R + gridW * 0}
        y={PAD_T - 2.2}
        fontSize={2.3}
        fontWeight={700}
        className="fill-muted-foreground"
      >
        PLAYED
      </text>
      {players.map((p, i) => {
        const total = played.get(p.id) ?? 0;
        const acc = accuracy.get(p.id) ?? null;
        const barW = (total / maxPlayed) * (PAD_R - 10);
        return (
          <g key={`tot-${p.id}`}>
            <rect
              x={STAGE_W - PAD_R + 0.5}
              y={cy(i) - Math.min(1.6, ch * 0.28)}
              width={Math.max(0.4, barW)}
              height={Math.min(3.2, ch * 0.56)}
              rx={0.4}
              fill={CATEGORY_COLOR.passing}
              opacity={0.55}
            />
            <text
              x={STAGE_W - PAD_R + 0.5 + Math.max(0.4, barW) + 1}
              y={cy(i)}
              fontSize={Math.max(1.7, Math.min(2.5, ch * 0.55))}
              fontWeight={700}
              dominantBaseline="central"
              className="fill-foreground"
            >
              {total}
              {acc != null ? ` · ${Math.round(acc)}%` : " · n/a"}
            </text>
          </g>
        );
      })}

      {/* Received-totals row under the grid */}
      <text
        x={PAD_L - 2}
        y={STAGE_H - PAD_B + 3}
        fontSize={2.3}
        fontWeight={700}
        textAnchor="end"
        className="fill-muted-foreground"
      >
        RECEIVED
      </text>
      {players.map((p, j) => (
        <text
          key={`rec-${p.id}`}
          x={cx(j)}
          y={STAGE_H - PAD_B + 3}
          fontSize={headFs}
          fontWeight={700}
          textAnchor="middle"
          className="fill-foreground"
        >
          {received.get(p.id) ?? 0}
        </text>
      ))}

      {/* Honest footnote: passes we cannot place in the grid */}
      <text
        x={PAD_L}
        y={STAGE_H - 1.4}
        fontSize={2.3}
        fontWeight={600}
        className="fill-muted-foreground"
      >
        {`${linked.length} ${basis === "attempts" ? "attempted" : "completed"} passes with both players tagged`}
        {untagged > 0 ? ` · ${untagged} without a tagged receiver` : ""}
      </text>
    </g>
  );
}

registerMap({
  id: "pass-matrix-map",
  title: "Pass Matrix",
  description:
    "Player-to-player passing grid: rows are the passer, columns the receiver, shaded by volume with passes played, received and accuracy.",
  category: "passing",
  frame: "full",
  eventTypes: PASS_EVENT_TYPES,
  filter: (e: OverlayEvent) => e.side !== "opponent",
  options: [{ key: "minPasses", label: "Min passes per combination", min: 1, max: 15, default: 1 }],
  choices: [
    {
      key: "basis",
      label: "Count",
      choices: [
        { value: "completed", label: "Completed passes" },
        { value: "attempts", label: "All attempts" },
      ],
      default: "completed",
    },
  ],
  legend: [{ label: "Passes between the pair (shade)", color: CATEGORY_COLOR.passing, shape: "dot" }],
  render: () => <PassMatrix />,
});
