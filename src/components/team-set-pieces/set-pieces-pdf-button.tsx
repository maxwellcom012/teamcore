// Set Pieces & Goalkeeper PDF export. Mounts the same on-screen maps off
// screen, rasterizes each SVG, and prints them with the shared PDF design
// system. Numbers come straight from the canonical set-piece analysis — the
// report never recomputes anything.

import { useEffect, useRef, useState } from "react";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import type { Content } from "pdfmake/interfaces";
import { Button } from "@/components/ui/button";
import { useClubBranding } from "@/hooks/use-club-branding";
import { fetchLogoDataUrl } from "@/lib/wellness-report-pdf";
import { rasterizeStage, type RasterizedStage } from "@/components/matches/maps/map-engine/rasterize-stage";
import {
  buildDocument,
  contentWidth,
  coverBlock,
  figure,
  generatedLabel,
  kpiGrid,
  loadPdfMake,
  section,
  type PdfIdentity,
} from "@/lib/pdf-design";
import { cornerDeliveryZones } from "@/lib/team-set-pieces/corner-zones";
import { VizGoalFace } from "@/components/matches/maps/center/viz-goal-face";
import { AerialDominanceMap, CornerZonesMap } from "./box-maps";
import { SaveMap } from "./set-piece-maps";

type Analysis = {
  sp: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  gk: any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

const n = (v: number | null | undefined, d = 0) => (v == null ? "—" : v.toFixed(d));
const p = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);

export function SetPiecesPdfButton({ analysis, scopeLabel }: { analysis: Analysis; scopeLabel: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setBusy(true)} className="gap-1.5">
        <FileDown className="h-4 w-4" /> {busy ? "Building PDF…" : "Set Pieces & GK report (PDF)"}
      </Button>
      {busy ? <Capture analysis={analysis} scopeLabel={scopeLabel} onDone={() => setBusy(false)} /> : null}
    </>
  );
}

function Capture({ analysis, scopeLabel, onDone }: { analysis: Analysis; scopeLabel: string; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const branding = useClubBranding();
  const { sp, gk } = analysis;
  const cornerFor = sp.families.find((f: { key: string }) => f.key === "corner_for");
  const cornerAgainst = sp.families.find((f: { key: string }) => f.key === "corner_against");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        try { await document.fonts?.ready; } catch { /* best effort */ }
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        await new Promise((r) => setTimeout(r, 80));
        const images = new Map<string, RasterizedStage>();
        for (const el of root.current?.querySelectorAll<HTMLElement>("[data-pdf-figure]") ?? []) {
          const svg = [...el.querySelectorAll("svg")].sort(
            (a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width,
          )[0];
          if (!svg) continue;
          try {
            images.set(el.dataset.pdfFigure!, await rasterizeStage(svg, { scale: 2, format: "jpeg" }));
          } catch { /* a broken map must not sink the report */ }
        }
        if (cancelled) return;
        const logoDataUrl = branding.logoUrl ? await fetchLogoDataUrl(branding.logoUrl) : null;
        const identity: PdfIdentity = {
          branding: { clubName: branding.name, logoDataUrl },
          reportType: "Set Pieces & Goalkeeper Report",
          subject: scopeLabel,
        };
        const width = contentWidth();
        const img = (k: string) => images.get(k) ?? null;
        const fig = (title: string, key: string, caption?: string) =>
          figure({ title, image: img(key), maxWidth: width, maxHeight: 300, caption, unavailable: "Nothing tagged for this map in the selected matches." });

        const content: Content[] = [
          coverBlock({
            identity,
            title: "Set Pieces & Goalkeeper",
            meta: [["Scope", scopeLabel], ["Played matches", String(sp.matches)], ["Tagged restarts", String(sp.coverage.total)], ["With location", String(sp.coverage.withLocation)]],
            width,
          }),
          section({
            title: "Set pieces for and against",
            width,
            body: [kpiGrid([
              { label: "Corners won", value: n(sp.summary.cornersFor), hint: `${n(sp.summary.cornersForPerMatch, 1)} per match` },
              { label: "Corners conceded", value: n(sp.summary.cornersAgainst), hint: `${n(sp.summary.cornersAgainstPerMatch, 1)} per match` },
              { label: "Free kicks won", value: n(sp.summary.freeKicksFor) },
              { label: "Free kicks conceded", value: n(sp.summary.freeKicksAgainst) },
              { label: "Set-piece shots", value: n(sp.shots.taggedShots) },
              { label: "Set-piece goals", value: n(sp.shots.taggedGoals) },
              { label: "Conceded from set piece", value: n(sp.defence.concededFromSetPiece), hint: `of ${sp.defence.concededGoals} conceded` },
              { label: "Penalties against", value: n(sp.summary.penaltiesAgainst) },
            ])],
          }),
          section({
            title: "Corner landing zones",
            note: "Placed only from the tagged delivery target. Corners without a target are never placed.",
            width,
            body: [fig("Attacking corners", "corner_for"), fig("Corners against us", "corner_against")],
          }),
          section({
            title: "Goalkeeper hub",
            width,
            pageBreakBefore: true,
            body: [
              kpiGrid([
                { label: "Saves", value: n(gk.actions.saves) },
                { label: "Save rate", value: p(gk.saves.keeperSaveRate) },
                { label: "Claims", value: n(gk.keeperWork.claims) },
                { label: "Punches", value: n(gk.keeperWork.punches) },
                { label: "Held, not punched", value: p(gk.keeperWork.claimShare) },
                { label: "Sweeper actions", value: n(gk.keeperWork.sweeper) },
                { label: "Penalty saves", value: n(gk.keeperWork.penaltySaves) },
                { label: "Goals conceded", value: n(gk.saves.goalsConceded) },
              ]),
              fig("Goal frame — shots we faced", "faced", "Hollow = saved, filled = goal. Shots without a tagged placement are not drawn."),
              fig("Aerial dominance and sweeping", "aerial"),
              fig("Save locations", "saves"),
            ],
          }),
        ];
        const pdfMake = await loadPdfMake();
        const doc = buildDocument({ identity, content, generatedLabel: generatedLabel(), title: "Set Pieces & Goalkeeper Report" });
        pdfMake.createPdf(doc).download(`set-pieces-gk-${new Date().toISOString().slice(0, 10)}.pdf`);
      } catch {
        toast.error("Could not build the PDF report.");
      } finally {
        if (!cancelled) onDone();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} aria-hidden className="pointer-events-none fixed top-0 -z-10 w-[760px]" style={{ left: -20000 }}>
      {cornerFor ? <div data-pdf-figure="corner_for"><CornerZonesMap data={cornerDeliveryZones(cornerFor.points, false)} defending={false} /></div> : null}
      {cornerAgainst ? <div data-pdf-figure="corner_against"><CornerZonesMap data={cornerDeliveryZones(cornerAgainst.points, true)} defending /></div> : null}
      <div data-pdf-figure="faced"><VizGoalFace data={gk.facedFrame} title="Goal frame — shots we faced" faced /></div>
      <div data-pdf-figure="aerial" className="w-[480px]"><AerialDominanceMap aerial={gk.keeperWork.aerial} sweeper={gk.keeperWork.sweeperPoints} /></div>
      <div data-pdf-figure="saves"><SaveMap points={gk.saves.points} emptyText="" /></div>
    </div>
  );
}
