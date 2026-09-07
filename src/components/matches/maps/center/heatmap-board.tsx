// Heatmap board — the "analysis wall" view: one team heatmap, an automatic
// first-half / second-half split and a responsive grid of per-player mini
// heatmaps.
//
// Presentation only: every board reuses the already-filtered, already-oriented
// events and the SAME KDE density engine as the Attacking Heat Map / Heat Map
// stage layers (DensityHeatmapLayer over touch points), so intensity scale,
// orientation, limited-sample handling and touch/action modes are identical.
// No analytics or tagged data are touched here.

import { useMemo, useState } from "react";
import { MapPitch } from "../map-engine/map-pitch";
import {
  LayerContext,
  DensityHeatmapLayer,
  DENSITY_RAMP_CSS,
  TOUCH_FAMILY_CHOICE,
} from "../map-engine/layers";
import { filterTouchFamily } from "../map-engine/layers/touch-heatmap";
import type { LayerContextValue } from "../map-engine/layers";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

const NOOP_CTX = {
  hoveredId: null,
  selectedIds: new Set<string>(),
  bookmarkedIds: new Set<string>(),
  onHover: () => {},
  onSelect: () => {},
} as const;

function MiniHeat({
  events,
  roster,
  title,
  subtitle,
  badge,
}: {
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  title: string;
  subtitle?: string;
  badge?: string;
}) {
  const ctx = useMemo<LayerContextValue>(
    () => ({ ...NOOP_CTX, events, roster }),
    [events, roster],
  );
  return (
    <figure className="min-w-0 rounded-xl border bg-card/50 p-2.5">
      <figcaption className="mb-2 flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-xs font-semibold">{title}</span>
        {badge && (
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
            {badge}
          </span>
        )}
      </figcaption>
      <div
        className="overflow-hidden rounded-lg ring-1 ring-inset ring-white/10"
        style={{
          aspectRatio: "150 / 100",
          background:
            "radial-gradient(120% 100% at 50% 0%, var(--pitch-surface-2), var(--pitch-surface) 65%)",
        }}
      >
        <svg viewBox="0 0 150 100" className="h-full w-full">
          <LayerContext.Provider value={ctx}>
            <DensityHeatmapLayer anchor="touch" bandwidthM={6} />
          </LayerContext.Provider>
          <MapPitch opacity={0.55} />
        </svg>
      </div>
      {subtitle && <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{subtitle}</p>}
    </figure>
  );
}

export function HeatmapBoard({
  events,
  roster,
}: {
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
}) {
  const [family, setFamily] = useState<string>(TOUCH_FAMILY_CHOICE.default);

  const scoped = useMemo(() => filterTouchFamily(events, family), [events, family]);
  const firstHalf = useMemo(() => scoped.filter((e) => e.period === "first_half"), [scoped]);
  const secondHalf = useMemo(() => scoped.filter((e) => e.period === "second_half"), [scoped]);

  const perPlayer = useMemo(() => {
    const byPlayer = new Map<string, OverlayEvent[]>();
    for (const e of scoped) {
      if (!e.player_id) continue;
      const list = byPlayer.get(e.player_id);
      if (list) list.push(e);
      else byPlayer.set(e.player_id, [e]);
    }
    return [...byPlayer.entries()]
      .map(([id, list]) => ({ id, list, player: roster.get(id) }))
      .filter((r) => r.list.length >= 3)
      .sort((a, b) => b.list.length - a.list.length);
  }, [scoped, roster]);

  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Heatmap board</h3>
          <p className="text-xs text-muted-foreground">
            Team density, half-by-half split and individual player heatmaps for the current filters
            — attacking right.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-0.5">
            {TOUCH_FAMILY_CHOICE.choices.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setFamily(c.value)}
                aria-pressed={family === c.value}
                className={
                  "rounded-md px-2 py-1 text-[11px] font-medium transition-colors " +
                  (family === c.value
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Low</span>
            <span
              className="h-2.5 w-28 rounded-full"
              style={{ backgroundImage: `linear-gradient(to right, ${DENSITY_RAMP_CSS})` }}
            />
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Peak</span>
          </div>
        </div>
      </header>

      <div className="grid min-w-0 gap-3 lg:grid-cols-3">
        <MiniHeat
          events={scoped}
          roster={roster}
          title="Team — full match"
          badge={`${scoped.length}`}
        />
        <MiniHeat
          events={firstHalf}
          roster={roster}
          title="First half"
          badge={`${firstHalf.length}`}
        />
        <MiniHeat
          events={secondHalf}
          roster={roster}
          title="Second half"
          badge={`${secondHalf.length}`}
        />
      </div>

      {perPlayer.length > 0 && (
        <>
          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Individual player heatmaps
          </h4>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {perPlayer.map((p) => (
              <MiniHeat
                key={p.id}
                events={p.list}
                roster={roster}
                title={`${p.player?.jersey_number != null ? `#${p.player.jersey_number} ` : ""}${p.player?.full_name ?? "Unknown player"}`}
                subtitle={p.player?.primary_position?.toUpperCase() ?? undefined}
                badge={`${p.list.length}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
