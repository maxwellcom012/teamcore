// Off-screen capture for Player Analysis PDFs: mounts the real AnalysisRadar
// and a plain pitch + HeatmapLayer per player, rasterizes each SVG, and
// hands back data URLs for the pdfmake report.

import { useEffect, useRef, type CSSProperties } from "react";

import type { AnalysisEvent, RadarScore } from "@/lib/player-analysis";
import { rasterizeStage, type RasterizedStage } from "@/components/matches/maps/map-engine/rasterize-stage";
import { rasterizeSvg } from "@/components/matches/maps/map-engine/rasterize-svg";
import { HeatmapLayer, type HeatmapCell } from "@/components/dashboard/football/HeatmapLayer";
import { AnalysisRadar } from "./analysis-radar";

const COLS = 24;
const ROWS = 16;
const KERNEL = 2;

export interface PlayerCaptureInput {
  playerId: string;
  label: string;
  scores: RadarScore[];
  events: AnalysisEvent[];
}

export interface PlayerCaptureOutput {
  playerId: string;
  radar: RasterizedStage | null;
  heatmap: RasterizedStage | null;
}

export interface CaptureResult {
  players: PlayerCaptureOutput[];
  /** Multi-series comparison radar, rendered only when `combined` is given. */
  combinedRadar: RasterizedStage | null;
}

function heatmapCells(events: AnalysisEvent[]): HeatmapCell[] {
  const grid = new Float32Array(COLS * ROWS);
  for (const e of events) {
    if (e.x_start == null || e.y_start == null) continue;
    const cx = Math.min(COLS - 1, Math.max(0, Math.floor((e.x_start / 100) * COLS)));
    const cy = Math.min(ROWS - 1, Math.max(0, Math.floor((e.y_start / 100) * ROWS)));
    for (let dx = -KERNEL; dx <= KERNEL; dx++) {
      for (let dy = -KERNEL; dy <= KERNEL; dy++) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) continue;
        grid[gy * COLS + gx]! += Math.exp(-(dx * dx + dy * dy) / 2);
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
  return out;
}

export function AnalysisReportCapture({
  players,
  combined,
  onDone,
}: {
  players: PlayerCaptureInput[];
  /** Series for the shared comparison radar (comparison reports only). */
  combined?: { id: string; label: string; scores: RadarScore[] }[];
  onDone: (out: CaptureResult) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fired = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await document.fonts?.ready;
      } catch {
        /* best effort */
      }
      await new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      );
      await new Promise((r) => setTimeout(r, 80));

      const root = rootRef.current;
      const out: PlayerCaptureOutput[] = [];
      for (const p of players) {
        let radar: RasterizedStage | null = null;
        let heatmap: RasterizedStage | null = null;
        const radarSvg = root?.querySelector<SVGSVGElement>(`[data-capture-radar="${p.playerId}"] svg`);
        const heatSvg = root?.querySelector<SVGSVGElement>(`[data-capture-heat="${p.playerId}"]`);
        try {
          // Charts print on paper: flat white background, ink-on-white tokens.
          if (radarSvg)
            radar = await rasterizeSvg(radarSvg, { scale: 2, background: "#ffffff", minWidth: 760 });
        } catch {
          /* broken radar must not sink the report */
        }
        try {
          if (heatSvg) heatmap = await rasterizeStage(heatSvg, { scale: 2, format: "jpeg", quality: 0.92 });
        } catch {
          /* same */
        }
        out.push({ playerId: p.playerId, radar, heatmap });
      }
      let combinedRadar: RasterizedStage | null = null;
      const combinedSvg = root?.querySelector<SVGSVGElement>(`[data-capture-combined] svg`);
      try {
        if (combinedSvg)
          combinedRadar = await rasterizeSvg(combinedSvg, {
            scale: 2,
            background: "#ffffff",
            minWidth: 900,
          });
      } catch {
        /* a broken comparison radar must not sink the report */
      }
      if (!cancelled && !fired.current) {
        fired.current = true;
        onDoneRef.current({ players: out, combinedRadar });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Mount-only capture — players are frozen by the caller before mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden
      className="pointer-events-none fixed top-0 -z-10"
      style={
        {
          left: -20000,
          // Print tokens: charts are rasterized for white paper, not the dark UI.
          "--border": "#cbd5e1",
          "--muted-foreground": "#475569",
          "--foreground": "#111827",
          color: "#111827",
        } as CSSProperties
      }
    >
      {players.map((p) => (
        <div key={p.playerId}>
          <div data-capture-radar={p.playerId}>
            <AnalysisRadar
              series={[{ id: p.playerId, label: p.label, scores: p.scores }]}
              size={320}
            />
          </div>
          <svg
            data-capture-heat={p.playerId}
            viewBox="0 0 105 68"
            width={520}
            height={336}
            style={{ background: "#14532d", display: "block" }}
          >
            <rect x={0} y={0} width={105} height={68} fill="#14532d" />
            <rect x={1} y={1} width={103} height={66} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth={0.35} />
            <line x1={52.5} y1={1} x2={52.5} y2={67} stroke="rgba(255,255,255,0.7)" strokeWidth={0.35} />
            <circle cx={52.5} cy={34} r={9.15} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth={0.35} />
            <rect x={89.5} y={14.8} width={14.5} height={38.4} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth={0.35} />
            <rect x={1} y={14.8} width={14.5} height={38.4} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth={0.35} />
            <HeatmapLayer cells={heatmapCells(p.events)} opacity={0.8} />
          </svg>
        </div>
      ))}
      {combined && combined.length > 0 && (
        <div data-capture-combined="1">
          <AnalysisRadar series={combined} size={420} />
        </div>
      )}
    </div>
  );
}
