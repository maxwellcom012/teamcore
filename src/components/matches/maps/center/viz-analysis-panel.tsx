// Right-hand Analysis Panel. Reacts to the active visualization: the stat
// blocks are chosen by the map's category and computed from the exact event
// array the pitch is rendering.

import { useMemo } from "react";
import { BarChart3, Trophy } from "lucide-react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { MapDefinition } from "../map-engine/map-types";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { buildStatBlocks, topContributors } from "./viz-stats";
import { mapIcon } from "./viz-catalogue";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

export function VizAnalysisPanel({
  map,
  events,
  roster,
  totalEvents,
}: {
  map: MapDefinition;
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  totalEvents: number;
}) {
  const blocks = useMemo(
    () => buildStatBlocks(map.category, events, map.id, (id) => roster.get(id)?.full_name),
    [map.category, map.id, events, roster],
  );
  const leaders = useMemo(
    () => topContributors(events, (id) => roster.get(id)?.full_name),
    [events, roster],
  );
  const Icon = mapIcon(map);
  const max = leaders[0]?.count ?? 0;

  return (
    <aside className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 items-center gap-2 px-1">
        <Icon className="h-4 w-4 shrink-0 text-primary" />
        <h3 className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {map.title} — analysis
        </h3>
        <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {events.length}/{totalEvents}
        </span>
      </div>


      {blocks.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card/40 p-6 text-center">
          <BarChart3 className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />
          <p className="text-sm font-medium">No data available</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Adjust the time window, player selection or pick another visualization.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border bg-card shadow-sm">
          {blocks.map((b, i) => (
            <div key={b.title}>
              {i > 0 && <Separator />}
              <div className="p-4">
                <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {b.title}
                </h3>
                <dl className="grid grid-cols-1 gap-1.5">
                  {b.rows.map((r) => (
                    <div key={r.label} className="flex items-baseline justify-between gap-3">
                      <dt className="min-w-0 truncate text-xs capitalize text-muted-foreground">
                        {r.label}
                      </dt>
                      <dd
                        className={
                          r.emphasis
                            ? "shrink-0 text-sm font-semibold tabular-nums"
                            : "shrink-0 text-xs font-medium tabular-nums"
                        }
                      >
                        {r.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          ))}
        </div>
      )}

      {leaders.length > 0 && (
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Trophy className="h-3.5 w-3.5" /> Leading Players
          </h3>
          <div className="flex flex-col gap-2.5">
            {leaders.map((l) => (
              <div key={l.id} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-xs font-medium">{l.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {l.count}
                  </span>
                </div>
                <Progress value={max ? (l.count / max) * 100 : 0} className="mt-1 h-1.5" />
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
