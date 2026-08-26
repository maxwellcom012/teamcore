// Player Analysis PDF reports — client-side pdfmake renderer (lazy-loaded).
//
// Three layouts:
//  - Individual: A4 portrait — profile, key stats, radar, heatmap, sections.
//  - Comparison: A4 portrait — one table per section, leader in bold.
//  - Squad cards: A4 landscape, 2×2 player cards per page.
//
// Numbers come straight from the analysis engine; charts are rasterized
// from the real components (see analysis-report-capture.tsx).

import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";

import type {
  MetricValue,
  PlayerAnalysis,
  PositionTemplate,
  RadarScore,
} from "@/lib/player-analysis";
import { METRICS, templateForPosition } from "@/lib/player-analysis";
import type { DisplayMode } from "@/components/player-analysis/metric-format";
import { fmt } from "@/components/player-analysis/metric-format";
import { playerSections, SECTION_ORDER } from "@/components/player-analysis/analysis-sections";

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

/** Display-mode aware numeric value (per90 falls back to raw). */
function modeValue(m: MetricValue | undefined, mode: DisplayMode): number | null {
  if (!m) return null;
  return mode === "per90" ? (m.per90 ?? m.raw) : m.raw;
}

function modeLabel(v: number | null, m: MetricValue): string {
  if (v == null) return "—";
  return `${fmt(v, m.kind === "percent" ? 0 : 1)}${m.kind === "percent" ? "%" : ""}`;
}

type PdfMake = typeof import("pdfmake/build/pdfmake");

async function loadPdfMake(): Promise<PdfMake> {
  const pdfMakeModule = await import("pdfmake/build/pdfmake");
  const vfsFonts = await import("pdfmake/build/vfs_fonts");
  const pdfMake = (pdfMakeModule as unknown as { default: PdfMake }).default;
  const vfs = (
    vfsFonts as unknown as {
      pdfMake?: { vfs?: unknown };
      default?: { pdfMake?: { vfs?: unknown } };
    }
  ).pdfMake?.vfs;
  if (vfs) (pdfMake as unknown as { vfs: unknown }).vfs = vfs;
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

function kvTable(rows: [string, string][]): Content {
  return {
    table: {
      widths: ["*", "auto"],
      body: rows.map(([k, v]) => [
        { text: k, fontSize: 8, color: MUTED, margin: [0, 2, 0, 2] },
        { text: v, fontSize: 9, bold: true, color: INK, alignment: "right", margin: [0, 2, 0, 2] },
      ]),
    },
    layout: "noBorders",
  };
}

function statsTable(label: string, rows: { label: string; value: string }[]): Content {
  return {
    stack: [
      { text: label.toUpperCase(), fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] },
      {
        table: {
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
  const scored = radar.filter((r) => r.score != null);
  const avg =
    scored.length > 0 ? scored.reduce((s, r) => s + (r.score ?? 0), 0) / scored.length : 0;
  const mv = (id: string) => player.metrics[id];

  const profile = kvTable([
    ["Position", player.position ?? "—"],
    ["Template", template.label],
    ["Matches", String(player.matches)],
    ["Minutes", String(player.minutes)],
    ["Average Radar Score", fmt(avg, 0)],
  ]);

  const keyStats = kvTable([
    ["Goals", String(mv("goals")?.raw ?? 0)],
    ["Assists", String(mv("assists")?.raw ?? 0)],
    [`Shots${modeSuffix(mode)}`, modeLabel(modeValue(mv("shots"), mode), mv("shots")!)],
    [
      `Total Passes${modeSuffix(mode)}`,
      modeLabel(modeValue(mv("total_passes"), mode), mv("total_passes")!),
    ],
    ["Pass Accuracy", modeLabel(mv("pass_accuracy")?.raw ?? null, mv("pass_accuracy")!)],
    [
      `Defensive Actions${modeSuffix(mode)}`,
      modeLabel(modeValue(mv("defensive_actions"), mode), mv("defensive_actions")!),
    ],
    ["Duels Won", modeLabel(mv("duels_won_pct")?.raw ?? null, mv("duels_won_pct")!)],
    [
      `Ball Security${modeSuffix(mode)}`,
      modeLabel(modeValue(mv("ball_security"), mode), mv("ball_security")!),
    ],
  ]);

  const content: Content[] = [
    headerBlock(
      branding,
      player.name,
      `${input.scopeLabel} · Individual analysis · ${mode === "per90" ? "per 90" : "totals"}`,
    ),
    {
      columns: [
        {
          width: "*",
          stack: [
            { text: "PROFILE", fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] },
            profile,
          ],
        },
        {
          width: "*",
          stack: [
            { text: "KEY STATS", fontSize: 8, bold: true, color: MUTED, margin: [0, 0, 0, 3] },
            keyStats,
          ],
        },
        {
          width: 170,
          stack: input.radarImage
            ? [
                {
                  text: `${template.label.toUpperCase()} RADAR`,
                  fontSize: 8,
                  bold: true,
                  color: MUTED,
                  margin: [0, 0, 0, 3],
                },
                { image: input.radarImage.dataUrl, fit: [170, 150], alignment: "center" as const },
              ]
            : [],
        },
      ],
      columnGap: 14,
      margin: [0, 0, 0, 12],
    },
  ];

  content.push(
    statsTable(
      "Radar Scores (0–100)",
      radar.map((r) => ({ label: r.label, value: r.score == null ? "—" : fmt(r.score, 0) })),
    ),
  );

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
              value: modeLabel(modeValue(v as unknown as MetricValue, mode), v as unknown as MetricValue),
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
        { image: input.heatmapImage.dataUrl, fit: [400, 260], alignment: "center" as const },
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

  pdfMake.createPdf(dd).download(`${player.name.replace(/\s+/g, "_")}_analysis.pdf`);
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

  for (const sec of SECTION_ORDER) {
    const defs = METRICS.filter(
      (m) => m.section === sec.key && players.some((p) => p.metrics[m.id]?.raw != null),
    );
    if (defs.length === 0) continue;

    const rows = defs.map((def) => {
      const values = players.map((p) => modeValue(p.metrics[def.id], mode));
      const nums = values.filter((v): v is number => v != null);
      const leader = nums.length > 0 ? Math.max(...nums) : null;
      const leaderIdx = leader != null ? values.findIndex((v) => v === leader) : -1;
      return { def, values, leader, leaderName: leaderIdx >= 0 ? players[leaderIdx]!.name : "—" };
    });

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
        { text: r.def.label, fontSize: 8.5, color: INK },
        ...r.values.map((v, i): TableCell => {
          const m = players[i]!.metrics[r.def.id];
          const isLeader = v != null && v === r.leader;
          return {
            text: m ? modeLabel(v, m) : "—",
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
            widths: ["*", ...players.map(() => "auto" as const), "auto"],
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
    const mv = (id: string) => p.metrics[id];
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
            img ? { image: img.dataUrl, fit: [150, 130], width: 150 } : { text: "", width: 150 },
            {
              width: "*",
              stack: [
                kvTable([
                  ["Goals / Assists", `${mv("goals")?.raw ?? 0} / ${mv("assists")?.raw ?? 0}`],
                  [`Shots${modeSuffix(mode)}`, modeLabel(modeValue(mv("shots"), mode), mv("shots")!)],
                  [
                    `Passes${modeSuffix(mode)}`,
                    modeLabel(modeValue(mv("total_passes"), mode), mv("total_passes")!),
                  ],
                  ["Pass Acc.", modeLabel(mv("pass_accuracy")?.raw ?? null, mv("pass_accuracy")!)],
                  [
                    `Def. Actions${modeSuffix(mode)}`,
                    modeLabel(modeValue(mv("defensive_actions"), mode), mv("defensive_actions")!),
                  ],
                  ["Duels Won", modeLabel(mv("duels_won_pct")?.raw ?? null, mv("duels_won_pct")!)],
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
        headerBlock(branding, "Squad Analysis Cards", `${input.scopeLabel} · 2×2 player cards`),
        ...rows,
      ],
      pageBreak: i + 4 < players.length ? ("after" as const) : undefined,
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
