// Generic point map for Live Analysis events: pressing map, defensive phase
// maps (high press / mid block / low block / direct ball / second ball) and
// box-entry style maps. Dots are placed exactly where the action was tagged.

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { PitchSurface } from "@/components/live-analysis/pitch-surface";
import { LiveMapCard, type Kpi } from "./live-map-card";
import {
  CHANNEL_LABELS,
  OUTCOME_LABELS,
  channelFromY,
  type LiveEventRow,
  type LiveOutcome,
} from "@/lib/live-analysis/taxonomy";
import { isPositiveOutcome } from "@/lib/live-analysis/map-data";
import { ShotGlyph } from "@/components/analysis/shot-glyph";

const GOOD = "var(--map-positive)";
const BADC = "var(--map-negative)";
const NEUTRAL = "var(--map-neutral)";

type OutcomeFilter = "all" | "positive" | "negative";

export function EventPointMap({
  title,
  explanation,
  events,
  playerLabel,
  kpis,
  positiveLabel = "Successful",
  negativeLabel = "Unsuccessful",
}: {
  title: string;
  explanation: string;
  events: LiveEventRow[];
  playerLabel: (id: string | null) => string;
  kpis?: Kpi[];
  positiveLabel?: string;
  negativeLabel?: string;
}) {
  const [filter, setFilter] = useState<OutcomeFilter>("all");
  const [playerId, setPlayerId] = useState<string | "all">("all");
  const [active, setActive] = useState<LiveEventRow | null>(null);

  const players = useMemo(
    () => [...new Set(events.map((e) => e.player_id).filter((i): i is string => !!i))],
    [events],
  );

  const shown = events.filter((e) => {
    const pos = isPositiveOutcome(e.outcome);
    if (filter === "positive" && !pos) return false;
    if (filter === "negative" && pos) return false;
    if (playerId !== "all" && e.player_id !== playerId) return false;
    return true;
  });

  const byChannel = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of shown) {
      const ch = e.channel ?? channelFromY(e.y);
      m.set(ch, (m.get(ch) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [shown]);

  const positives = shown.filter((e) => isPositiveOutcome(e.outcome)).length;

  return (
    <LiveMapCard
      title={title}
      explanation={explanation}
      kpis={
        kpis ?? [
          { label: "Actions", value: shown.length },
          { label: positiveLabel, value: positives },
          {
            label: "Success %",
            value: shown.length ? `${Math.round((positives / shown.length) * 100)}%` : "—",
          },
          {
            label: "Busiest lane",
            value: byChannel[0]
              ? CHANNEL_LABELS[byChannel[0][0] as keyof typeof CHANNEL_LABELS]
              : "—",
          },
        ]
      }
      legend={[
        { label: positiveLabel, color: GOOD },
        { label: negativeLabel, color: BADC },
        { label: "Neutral / untagged", color: NEUTRAL },
      ]}
      filters={
        <>
          {(["all", "positive", "negative"] as OutcomeFilter[]).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "All" : f === "positive" ? positiveLabel : negativeLabel}
            </Button>
          ))}
          <select
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
            value={playerId}
            onChange={(e) => setPlayerId(e.target.value)}
          >
            <option value="all">All players</option>
            {players.map((id) => (
              <option key={id} value={id}>
                {playerLabel(id)}
              </option>
            ))}
          </select>
        </>
      }
      footer={
        active ? (
          <div className="rounded-md border p-2 text-xs">
            <p className="font-semibold">
              {active.minute}&apos;{String(active.second).padStart(2, "0")} ·{" "}
              {playerLabel(active.player_id)} ·{" "}
              {active.outcome ? OUTCOME_LABELS[active.outcome] : "no outcome"}
            </p>
            <p className="text-muted-foreground">
              {CHANNEL_LABELS[active.channel ?? channelFromY(active.y)]}
              {active.note ? ` · ${active.note}` : ""}
            </p>
          </div>
        ) : (
          <p className="text-[10px] text-muted-foreground">Click a dot for the tagged detail.</p>
        )
      }
    >
      <PitchSurface className="aspect-[3/2]">
        {shown.map((e) => {
          const pos = isPositiveOutcome(e.outcome);
          const color = e.outcome == null ? NEUTRAL : pos ? GOOD : BADC;
          return (
            <button
              key={e.id}
              type="button"
              aria-label={`${playerLabel(e.player_id)} ${e.minute}'`}
              onClick={(ev) => {
                ev.stopPropagation();
                setActive(active?.id === e.id ? null : e);
              }}
              className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--pitch-surface)]"
              style={{
                left: `${e.x}%`,
                top: `${e.y}%`,
                backgroundColor: color,
                outline: active?.id === e.id ? "2px solid var(--pitch-ink)" : undefined,
              }}
            >
              {e.outcome === "goal" && <svg className="absolute -inset-1 h-5 w-5" viewBox="-5 -5 10 10" aria-hidden="true"><ShotGlyph x={0} y={0} radius={3} outcome="goal" /></svg>}
            </button>
          );
        })}
      </PitchSurface>
      {shown.length === 0 && (
        <p className="text-xs text-muted-foreground">Nothing tagged for this map yet.</p>
      )}
    </LiveMapCard>
  );
}
