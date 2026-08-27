// Player touch heatmap — every recorded event location of the selected
// player, on the shared FootballPitch. Events arrive already oriented (our
// team always attacks right) from the analysis engine.
//
// Local half filter: All Match / 1st Half / 2nd Half (per spec §10).

import { useMemo, useState } from "react";

import type { AnalysisEvent } from "@/lib/player-analysis";
import { FootballPitch } from "@/components/dashboard/football/FootballPitch";
import {
  HeatmapLayer,
  type HeatmapCell,
} from "@/components/dashboard/football/HeatmapLayer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const COLS = 24;
const ROWS = 16;
const KERNEL = 2;

type HalfFilter = "all" | "first_half" | "second_half";

export function TouchHeatmap({ events }: { events: AnalysisEvent[] }) {
  const [half, setHalf] = useState<HalfFilter>("all");

  const cells = useMemo<HeatmapCell[]>(() => {
    const grid = new Float32Array(COLS * ROWS);
    let touches = 0;
    for (const e of events) {
      if (half !== "all" && e.period !== half) continue;
      if (e.x_start == null || e.y_start == null) continue;
      touches++;
      // Analysis events carry 0–100 coordinates; heatmap cells want [0, 1].
      const cx = Math.min(COLS - 1, Math.max(0, Math.floor((e.x_start / 100) * COLS)));
      const cy = Math.min(ROWS - 1, Math.max(0, Math.floor((e.y_start / 100) * ROWS)));
      for (let dx = -KERNEL; dx <= KERNEL; dx++) {
        for (let dy = -KERNEL; dy <= KERNEL; dy++) {
          const gx = cx + dx;
          const gy = cy + dy;
          if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) continue;
          const d2 = dx * dx + dy * dy;
          grid[gy * COLS + gx]! += Math.exp(-d2 / 2);
        }
      }
    }

    let max = 0;
    for (const v of grid) if (v > max) max = v;
    if (max === 0) return [];

    const out: HeatmapCell[] = [];
    for (let gy = 0; gy < ROWS; gy++) {
      for (let gx = 0; gx < COLS; gx++) {
        const v = grid[gy * COLS + gx]!;
        if (v <= max * 0.08) continue;
        out.push({
          x: (gx + 0.5) / COLS,
          y: (gy + 0.5) / ROWS,
          width: 1 / COLS,
          height: 1 / ROWS,
          intensity: v / max,
        });
      }
    }
    void touches;
    return out;
  }, [events, half]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Touch Heatmap
        </p>
        <Select value={half} onValueChange={(v) => setHalf(v as HalfFilter)}>
          <SelectTrigger className="h-7 w-[120px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Match</SelectItem>
            <SelectItem value="first_half">1st Half</SelectItem>
            <SelectItem value="second_half">2nd Half</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-md border bg-muted/20 p-2">
        {/* Design tokens in this project are oklch values, so colors are passed
            as bare var() references — hsl(var(--token)) is invalid here and
            renders black. */}
        <FootballPitch
          className="h-auto w-full"
          fillColor="transparent"
          lineColor="var(--border)"
        >
          <HeatmapLayer cells={cells} color="var(--primary)" opacity={0.8} />
        </FootballPitch>
      </div>

      {cells.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No event locations recorded for this player in the selected period.
        </p>
      )}
    </div>
  );
}
