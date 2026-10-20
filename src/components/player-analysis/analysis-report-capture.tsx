// Off-screen capture for Player Analysis PDFs: mounts the real AnalysisRadar
// and the real DensityHeatmap (same KDE engine as the Player Analysis page) per
// player, rasterizes each SVG, and hands back data URLs for the pdfmake report.

import { useEffect, useRef, type CSSProperties } from "react";

import type { AnalysisEvent, RadarScore } from "@/lib/player-analysis";
import {
  matchCountOf,
  selectHeatmapPoints,
} from "@/lib/player-analysis/core/heatmap";
import type { RasterizedStage } from "@/components/matches/maps/map-engine/rasterize-stage";
import { rasterizeSvg } from "@/components/matches/maps/map-engine/rasterize-svg";
import { DensityHeatmap } from "@/components/analysis/heatmap/density-heatmap";
import { AnalysisRadar } from "./analysis-radar";
import { seriesColors } from "@/components/radar/colors";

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
  /** Exact series assignment used for rasterization and the PDF colour key. */
  palette: Record<string, string>;
  /** Multi-series comparison radar, rendered only when `combined` is given. */
  combinedRadar: RasterizedStage | null;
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
  // Shared palette so a player keeps the same colour in the comparison radar
  // and in their own radar/legend inside the same report.
  const palette = seriesColors([
    ...players.map((p) => p.playerId),
    ...(combined ?? []).map((c) => c.id),
  ]);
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
        const heatSvg = root?.querySelector<SVGSVGElement>(`[data-capture-heat="${p.playerId}"] svg`);
        try {
          // Charts print on paper: flat white background, ink-on-white tokens.
          if (radarSvg)
            radar = await rasterizeSvg(radarSvg, { scale: 2, background: "#ffffff", minWidth: 760 });
        } catch {
          /* broken radar must not sink the report */
        }
        try {
          // Same KDE heatmap the page shows, rasterized for white paper.
          if (heatSvg)
            heatmap = await rasterizeSvg(heatSvg, { scale: 2, background: "#ffffff", minWidth: 900 });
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
        onDoneRef.current({ players: out, combinedRadar, palette });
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
              series={[
                {
                  id: p.playerId,
                  label: p.label,
                  scores: p.scores,
                  color: palette[p.playerId],
                },
              ]}
              size={320}
            />
          </div>
          <div data-capture-heat={p.playerId} style={{ width: 640 }}>
            <DensityHeatmap
              points={selectHeatmapPoints(p.events, "all", "all")}
              mode="relative"
              matchCount={matchCountOf(selectHeatmapPoints(p.events, "all", "all"))}
            />
          </div>
        </div>
      ))}
      {combined && combined.length > 0 && (
        <div data-capture-combined="1">
          <AnalysisRadar
            series={combined.map((s) => ({ ...s, color: palette[s.id] }))}
            size={420}
          />
        </div>
      )}
    </div>
  );
}
