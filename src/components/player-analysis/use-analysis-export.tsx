// Export wiring for Player Analysis: mounts the off-screen capture, then
// hands rasterized radar/heatmap images to the pdfmake report builders.

import { useCallback, useState } from "react";
import { toast } from "sonner";

import type { PlayerAnalysis, RadarScore } from "@/lib/player-analysis";
import { useClubBranding } from "@/hooks/use-club-branding";
import { fetchLogoDataUrl } from "@/lib/wellness-report-pdf";
import type { DisplayMode } from "./metric-format";
import type { PlayerCaptureOutput } from "./analysis-report-capture";

export type ExportKind = "individual" | "comparison" | "cards";

export interface CaptureJob {
  kind: ExportKind;
  players: {
    playerId: string;
    label: string;
    scores: RadarScore[];
    events: PlayerAnalysis["events"];
  }[];
}

export function useAnalysisExport(opts: {
  selected: PlayerAnalysis[];
  radarSeries: { id: string; label: string; scores: RadarScore[] }[];
  display: DisplayMode;
  scopeLabel: string;
}) {
  const { selected, radarSeries, display, scopeLabel } = opts;
  const branding = useClubBranding();
  const [job, setJob] = useState<CaptureJob | null>(null);
  const [busy, setBusy] = useState<ExportKind | null>(null);

  const getBranding = useCallback(async () => {
    const b = branding.data;
    return {
      clubName: b?.name ?? "SHABANA FC",
      logoDataUrl: b?.logoUrl ? await fetchLogoDataUrl(b.logoUrl) : null,
    };
  }, [branding.data]);

  const startExport = useCallback(
    (kind: ExportKind) => {
      if (selected.length === 0) return;
      if (kind === "individual" && selected.length !== 1) {
        toast.info("Select exactly one player for the individual report.");
        return;
      }
      setBusy(kind);
      if (kind === "comparison") {
        // No images needed — build immediately.
        void (async () => {
          try {
            const { downloadComparisonAnalysisPdf } = await import("@/lib/player-analysis-pdf");
            await downloadComparisonAnalysisPdf({
              players: selected,
              mode: display,
              scopeLabel,
              branding: await getBranding(),
            });
            toast.success("Comparison report downloaded.");
          } catch (err) {
            toast.error("Export failed", { description: String(err) });
          } finally {
            setBusy(null);
          }
        })();
        return;
      }
      // Radar/heatmap images required → mount the capture pass.
      setJob({
        kind,
        players: selected.map((p) => ({
          playerId: p.playerId,
          label: p.name,
          scores: radarSeries.find((s) => s.id === p.playerId)?.scores ?? [],
          events: p.events,
        })),
      });
    },
    [selected, radarSeries, display, scopeLabel, getBranding],
  );

  const finishCapture = useCallback(
    (out: PlayerCaptureOutput[]) => {
      const current = job;
      setJob(null);
      if (!current) return;
      const byId = new Map(out.map((o) => [o.playerId, o]));
      void (async () => {
        try {
          const mod = await import("@/lib/player-analysis-pdf");
          const brand = await getBranding();
          if (current.kind === "individual") {
            const p = selected[0]!;
            const img = byId.get(p.playerId);
            await mod.downloadIndividualAnalysisPdf({
              player: p,
              radar: radarSeries.find((s) => s.id === p.playerId)?.scores ?? [],
              mode: display,
              scopeLabel,
              radarImage: img?.radar ?? null,
              heatmapImage: img?.heatmap ?? null,
              branding: brand,
            });
            toast.success("Player report downloaded.");
          } else if (current.kind === "cards") {
            await mod.downloadSquadCardsPdf({
              players: selected,
              mode: display,
              scopeLabel,
              radarImages: new Map(
                out
                  .filter((o) => o.radar)
                  .map((o) => [o.playerId, o.radar!] as const),
              ),
              branding: brand,
            });
            toast.success("Squad cards downloaded.");
          }
        } catch (err) {
          toast.error("Export failed", { description: String(err) });
        } finally {
          setBusy(null);
        }
      })();
    },
    [job, selected, radarSeries, display, scopeLabel, getBranding],
  );

  return { job, busy, startExport, finishCapture };
}
