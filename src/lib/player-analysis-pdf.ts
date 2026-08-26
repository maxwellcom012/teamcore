// Player Analysis PDF reports — client-side pdfmake renderer (lazy-loaded).
//
// Three layouts:
//  - Individual: A4 portrait — profile, key stats, radar, heatmap, sections.
//  - Comparison: A4 portrait — one table per section, leader in bold.
//  - Squad cards: A4 landscape, 2×2 player cards per page.
//
// Numbers come straight from the analysis engine; charts are rasterized
// from the real components (see analysis-report-capture.tsx).

import type { Content, TableCell, TDocumentDefinitions, TVirtualFileSystem } from "pdfmake/interfaces";

import type { PlayerAnalysis, PositionTemplate, RadarScore } from "@/lib/player-analysis";
import { templateForPosition } from "@/lib/player-analysis";
import type { DisplayMode } from "@/components/player-analysis/metric-format";
import { fmt } from "@/components/player-analysis/metric-format";
import {
  comparisonRows,
  playerSections,
} from "@/components/player-analysis/analysis-sections";

export interface AnalysisPdfBranding {
  clubName: string;
  logoDataUrl: string | null;
}

interface RasterImage {
  dataUrl: string;
  width: number;
  height: number;
}

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const HEAD_BG = "#f1f5f9";
const GREEN = "#16a34a";

type PdfMake = typeof import("pdfmake/build/pdfmake");

async function loadPdfMake(): Promise<PdfMake> {
  const pdfMakeModule = await import("pdfmake/build/pdfmake");
  const vfsFonts = await import("pdfmake/build/vfs_fonts");
  const pdfMake = (pdfMakeModule as unknown as { default: PdfMake }).default;
  const vfs =
    (vfsFonts as unknown as { pdfMake?: { vfs?: TVirtualFileSystem }; default?: { pdfMake?: { vfs?: TVirtualFileSystem } } });
  const resolved = vfs.pdfMake?.vfs ?? vfs.default?.pdfMake?.vfs;
  if (resolved) pdfMake.vfs = resolved;
  return pdfMake;
}

function headerBlock(branding: AnalysisPdfBranding, title: string, subtitle: string): Content {
  return {
    columns: [
      branding.logoDataUrl
        ? { image: branding.logoDataUrl, width: 40, height: 40 }
        : { text: "", width: 40 },
      {
        width: "*",
        stack: [
          { text: branding.clubName, fontSize: 9, bold: true, color: MUTED },
          { text: title, fontSize: 17, bold: true, color: INK, margin: [0, 1, 0, 1] },
          { text: subtitle, fontSize: 9, color: MUTED },
        ],
        margin: [8, 0, 0, 0],
      },
    ],
    columnGap: 4,
    margin: [0, 0, 0, 10],
  };
}

function footer(clubName: string) {
  return (currentPage: number, pageCount: number): Content => ({
    columns: [
      { text: `${clubName} · Player Analysis`, fontSize: 7, color: MUTED },
      { text: `${currentPage} / ${pageCount}`, fontSize: 7, color: MUTED, alignment: "right" },
    ],
    margin: [28, 4, 28, 0],
  });
}

function kvTable(rows: [string, string][], widths: [string, string] = ["*", "auto"]): Content {
  return {
    table: {
      widths,
      body: rows.map(([k, v]) => [
        { text: k, fontSize: 8, color: MUTED, margin: [0, 2, 0, 2] },
        { text: v, fontSize: 9, bold: true, color: INK, alignment: "right", margin: [0, 2, 0, 2] },
      ]),
    },
    layout: "noBorders",
  };
}

function statsTable(
  label: string,
  rows: { label: string; value: string }[],
): Content {
  return {
    stack: [
      { text: label.toUpperCase(), fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] },
      {
        table: {
          headerRows: 0,
          widths: ["*", "auto"],
          body: rows.map((r) => [
            { text: r.label, fontSize: 8.5, color: INK },
            { text: r.value, fontSize: 8.5, bold: true, alignment: "right", color: INK },
          ]),
        },
        layout: {
          fillColor: (i: number) => (i % 2 === 0 ? HEAD_BG : null),
          hLineWidth: () => 0,
          vLineWidth: () => 0,
          paddingTop: () => 2.5,
          paddingBottom: () => 2.5,
          paddingLeft: () => 5,
          paddingRight: () => 5,
        },
      },
    ],
    margin: [0, 0, 0, 8],
  };
}

function modeSuffix(mode: DisplayMode): string {
  return mode === "per90" ? " /90" : "";
}

// ---------------------------------------------------------------------------
// Individual report
// ---------------------------------------------------------------------------

export interface IndividualReportInput {
  player: PlayerAnalysis;
  radar: RadarScore[];
  mode: DisplayMode;
  scopeLabel: string;
  radarImage: RasterImage | null;
  heatmapImage: RasterImage | null;
  branding: AnalysisPdfBranding;
}

export async function downloadIndividualAnalysisPdf(input: IndividualReportInput) {
  const pdfMake = await loadPdfMake();
  const { player, radar, mode, branding } = input;
  const template: PositionTemplate = templateForPosition(player.position);
  const avg =
    radar.length > 0 ? radar.reduce((s, r) => s + r.score, 0) / radar.length : 0;

  const profile = kvTable([
    ["Position", player.position ?? "—"],
    ["Template", template.label],
    ["Matches", String(player.matches)],
    ["Minutes", String(player.minutes)],
    ["Average Radar Score", fmt(avg, 0)],
  ]);

  const keyStats = kvTable(
    [
      ["Goals", String(player.metrics.goals?.raw ?? 0)],
      ["Assists", String(player.metrics.assists?.raw ?? 0)],
      [`Shots${modeSuffix(mode)}`, fmt(player.metrics.shots?.[mode] ?? 0, 1)],
      [`Total Passes${modeSuffix(mode)}`, fmt(player.metrics.total_passes?.[mode] ?? 0, 1)],
      ["Pass Accuracy", `${fmt(player.metrics.pass_accuracy?.raw ?? 0, 0)}%`],
      [`Defensive Actions${modeSuffix(mode)}`, fmt(player.metrics.defensive_actions?.[mode] ?? 0, 1)],
      ["Duels Won", `${fmt(player.metrics.duels_won_pct?.raw ?? 0, 0)}%`],
      [`Ball Security${modeSuffix(mode)}`, fmt(player.metrics.ball_security?.[mode] ?? 0, 1)],
    ],
    ["*", "auto"],
  );

  const content: Content[] = [
    headerBlock(
      branding,
      player.name,
      `${input.scopeLabel} · Individual analysis · ${mode === "per90" ? "per 90" : "totals"}`,
    ),
    {
      columns: [
        { width: "*", stack: [{ text: "PROFILE", fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] }, profile] },
        { width: "*", stack: [{ text: "KEY STATS", fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] }, keyStats] },
        {
          width: 170,
          stack: input.radarImage
            ? [
                { text: `${template.label.toUpperCase()} RADAR`, fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] },
                { image: input.radarImage.dataUrl, fit: [170, 150], alignment: "center" },
              ]
            : [],
        },
      ],
      columnGap: 14,
      margin: [0, 0, 0, 12],
    },
  ];

  // Radar scores list
  content.push(
    statsTable(
      "Radar Scores (0–100)",
      radar.map((r) => ({ label: r.label, value: fmt(r.score, 0) })),
    ),
  );

  // Detailed sections, two per column pair
  const sections = playerSections(player);
  for (let i = 0; i < sections.length; i += 2) {
    const pair = sections.slice(i, i + 2);
    content.push({
      columns: pair.map((sec) => ({
        width: "*",
        stack: [
          statsTable(
            sec.label,
            sec.values.map((v) => ({
              label: v.label,
              value: `${fmt(v.value, v.unit === "%" ? 0 : 1)}${v.unit === "%" ? "%" : v.kind === "count" && mode === "per90" ? "" : ""}`,
            })),
          ),
        ],
      })),
      columnGap: 14,
    });
  }

  if (input.heatmapImage) {
    content.push({
      stack: [
        { text: "TOUCH HEATMAP", fontSize: 8, bold: true, color: MUTED, margin: [0, 4, 0, 3] },
        {
          image: input.heatmapImage.dataUrl,
          fit: [400, 260],
          alignment: "center",
        },
      ],
    });
  }

  const dd: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [28, 24, 28, 30],
    footer: footer(branding.clubName),
    content,
    info: { title: `${player.name} — Player Analysis`, author: branding.clubName },
  };

  pdfMake
    .createPdf(dd)
    .download(`${player.name.replace(/\s+/g, "_")}_analysis.pdf`);
}

// ---------------------------------------------------------------------------
// Comparison report
// ---------------------------------------------------------------------------

export interface ComparisonReportInput {
  players: PlayerAnalysis[];
  mode: DisplayMode;
  scopeLabel: string;
  branding: AnalysisPdfBranding;
}

export async function downloadComparisonAnalysisPdf(input: ComparisonReportInput) {
  const pdfMake = await loadPdfMake();
  const { players, mode, branding } = input;

  const content: Content[] = [
    headerBlock(
      branding,
      "Player Comparison",
      `${input.scopeLabel} · ${players.map((p) => p.name).join(" vs ")} · ${mode === "per90" ? "per 90" : "totals"}`,
    ),
  ];

  for (const sec of [
    { key: "overview" as const, label: "Overview" },
    { key: "passing" as const, label: "Passing" },
    { key: "attacking" as const, label: "Attacking" },
    { key: "defensive" as const, label: "Defensive" },
    { key: "duels" as const, label: "Duels & Physical" },
    { key: "security" as const, label: "Ball Security" },
  ]) {
    const rows = comparisonRows(sec.key, players, mode);
    if (rows.length === 0) continue;
    const body: TableCell[][] = [
      [
        { text: "METRIC", fontSize: 7.5, bold: true, color: MUTED },
        ...players.map(
          (p): TableCell => ({
            text: p.name,
            fontSize: 7.5,
            bold: true,
            color: MUTED,
            alignment: "center",
          }),
        ),
        { text: "LEADER", fontSize: 7.5, bold: true, color: MUTED, alignment: "center" },
      ],
      ...rows.map((r): TableCell[] => [
        { text: r.label, fontSize: 8.5, color: INK },
        ...players.map((p, i): TableCell => {
          const v = r.values[i];
          const isLeader = v != null && v === r.leader;
          return {
            text: v == null ? "—" : `${fmt(v, r.unit === "%" ? 0 : 1)}${r.unit === "%" ? "%" : ""}`,
            fontSize: 8.5,
            bold: isLeader,
            color: isLeader ? GREEN : INK,
            alignment: "center",
          };
        }),
        { text: r.leaderName, fontSize: 8, color: GREEN, alignment: "center" },
      ]),
    ];
    content.push({
      stack: [
        { text: sec.label.toUpperCase(), fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] },
        {
          table: {
            headerRows: 1,
            widths: ["*", ...players.map(() => "auto"), "auto"],
            body,
          },
          layout: {
            fillColor: (i: number) => (i === 0 ? LINE : i % 2 === 1 ? HEAD_BG : null),
            hLineWidth: () => 0,
            vLineWidth: () => 0,
            paddingTop: () => 2.5,
            paddingBottom: () => 2.5,
            paddingLeft: () => 5,
            paddingRight: () => 5,
          },
        },
      ],
      margin: [0, 0, 0, 10],
    });
  }

  const dd: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [28, 24, 28, 30],
    footer: footer(branding.clubName),
    content,
    info: { title: "Player Comparison", author: branding.clubName },
  };

  pdfMake.createPdf(dd).download("player_comparison.pdf");
}

// ---------------------------------------------------------------------------
// Squad cards — 2×2 landscape grid
// ---------------------------------------------------------------------------

export interface SquadCardsReportInput {
  players: PlayerAnalysis[];
  mode: DisplayMode;
  scopeLabel: string;
  radarImages: Map<string, RasterImage>;
  branding: AnalysisPdfBranding;
}

export async function downloadSquadCardsPdf(input: SquadCardsReportInput) {
  const pdfMake = await loadPdfMake();
  const { players, mode, branding } = input;

  const card = (p: PlayerAnalysis): Content => {
    const img = input.radarImages.get(p.playerId);
    return {
      stack: [
        { text: p.name, fontSize: 12, bold: true, color: INK },
        {
          text: `${p.position ?? "—"} · ${p.matches} matches · ${p.minutes} min`,
          fontSize: 8,
          color: MUTED,
          margin: [0, 0, 0, 4],
        },
        {
          columns: [
            img
              ? { image: img.dataUrl, fit: [150, 130], width: 150 }
              : { text: "", width: 150 },
            {
              width: "*",
              stack: [
                kvTable([
                  [`Goals / Assists`, `${p.metrics.goals?.raw ?? 0} / ${p.metrics.assists?.raw ?? 0}`],
                  [`Shots${modeSuffix(mode)}`, fmt(p.metrics.shots?.[mode] ?? 0, 1)],
                  [`Passes${modeSuffix(mode)}`, fmt(p.metrics.total_passes?.[mode] ?? 0, 1)],
                  ["Pass Acc.", `${fmt(p.metrics.pass_accuracy?.raw ?? 0, 0)}%`],
                  [`Def. Actions${modeSuffix(mode)}`, fmt(p.metrics.defensive_actions?.[mode] ?? 0, 1)],
                  ["Duels Won", `${fmt(p.metrics.duels_won_pct?.raw ?? 0, 0)}%`],
                ]),
              ],
              margin: [10, 0, 0, 0],
            },
          ],
        },
      ],
      margin: [6, 6, 6, 6],
    };
  };

  const pages: Content[] = [];
  for (let i = 0; i < players.length; i += 4) {
    const chunk = players.slice(i, i + 4);
    const rows: Content[] = [];
    for (let r = 0; r < 2; r++) {
      const pair = chunk.slice(r * 2, r * 2 + 2);
      if (pair.length === 0) break;
      rows.push({
        columns: pair.map((p) => ({ width: "*", stack: [card(p)] })),
        columnGap: 10,
        margin: [0, 0, 0, 10],
      });
    }
    pages.push({
      stack: [
        headerBlock(branding, "Squad Analysis Cards", `${input.scopeLabel} · page of 2×2 cards`),
        ...rows,
      ],
      pageBreak: i + 4 < players.length ? "after" : undefined,
    });
  }

  const dd: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [24, 20, 24, 26],
    footer: footer(branding.clubName),
    content: pages,
    info: { title: "Squad Analysis Cards", author: branding.clubName },
  };

  pdfMake.createPdf(dd).download("squad_analysis_cards.pdf");
}
