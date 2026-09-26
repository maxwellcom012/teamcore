import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Empty, PitchFrame, px } from "@/components/team-passing/passing-primitives";
import type { DefensiveLossPoint } from "@/lib/team-defending";

interface RosterPlayer {
  id: string;
  full_name: string;
  jersey_number?: number | null;
}

const tone = (outcome: DefensiveLossPoint["outcome"]) => {
  if (outcome === "ball_recovered") return "var(--color-chart-2)";
  if (outcome === "goal_conceded") return "var(--destructive)";
  if (outcome === "defensive_action_only") return "var(--color-chart-4)";
  return "var(--muted-foreground)";
};

export function LossPressureMap({
  points,
  roster,
}: {
  points: readonly DefensiveLossPoint[];
  roster: Map<string, RosterPlayer>;
}) {
  const [reason, setReason] = useState("all");
  const [player, setPlayer] = useState("all");

  const reasons = useMemo(() => {
    const map = new Map<string, string>();
    for (const point of points) map.set(point.reasonKey, point.reasonLabel);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [points]);
  const players = useMemo(() => {
    const ids = new Set(points.flatMap((point) => (point.playerId && roster.has(point.playerId) ? [point.playerId] : [])));
    return [...ids]
      .map((id) => roster.get(id))
      .filter((entry): entry is RosterPlayer => entry != null)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [points, roster]);
  const shown = points.filter(
    (point) =>
      (reason === "all" || point.reasonKey === reason) &&
      (player === "all" || point.playerId === player),
  );

  return (
    <div className="min-w-0">
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Select value={reason} onValueChange={setReason}>
          <SelectTrigger className="h-8 min-w-0 text-xs">
            <SelectValue placeholder="Loss route" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All loss routes</SelectItem>
            {reasons.map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={player} onValueChange={setPlayer}>
          <SelectTrigger className="h-8 min-w-0 text-xs">
            <SelectValue placeholder="Player" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All known players</SelectItem>
            {players.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.jersey_number ? `${entry.jersey_number} · ` : ""}{entry.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {shown.length === 0 ? (
        <Empty>No located possession loss matches these filters.</Empty>
      ) : (
        <PitchFrame>
          {shown.map((point) => (
            <circle
              key={point.sequenceId}
              cx={px(point.y)}
              cy={point.x}
              r={point.outcome === "goal_conceded" ? 2 : 1.25}
              fill={point.outcome === "ball_recovered" ? tone(point.outcome) : "none"}
              fillOpacity={0.6}
              stroke={tone(point.outcome)}
              strokeWidth={0.55}
            />
          ))}
        </PitchFrame>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {[
          ["Ball recovered", "ball_recovered"],
          ["Defensive action only", "defensive_action_only"],
          ["Goal conceded", "goal_conceded"],
          ["No follow-up tagged", "not_tagged"],
        ].map(([label, outcome]) => (
          <span key={outcome} className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: tone(outcome as DefensiveLossPoint["outcome"]) }} />
            {label}
          </span>
        ))}
        {(reason !== "all" || player !== "all") ? (
          <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={() => { setReason("all"); setPlayer("all"); }}>
            Clear filters
          </Button>
        ) : null}
      </div>
    </div>
  );
}