// Match visualization report — client-side PDF renderer (pdfmake,
// lazy-loaded so the main bundle stays lean). Page 1 carries the club
// header (logo left; match title, date, competition and score right) plus
// a scope summary and the list of included maps; every selected map then
// gets its own landscape page with the rasterized stage image — captured
// from the live SVG (see report-capture.tsx) so the printed maps match
// the app pixel-for-pixel — and the same analysis numbers the on-screen
// Analysis Panel shows.

import { loadPdfMake, PDF } from "@/lib/pdf-design";
import {
  GOAL_PLACEMENT_CELLS,
  GOAL_PLACEMENT_LABEL,
  type GoalPlacement,
} from "@/lib/matches/goal-placement";
import type { GoalFaceSummary } from "@/lib/matches/goal-face-summary";
import { goalFrameSvg, BODY_PART_LABEL, type GoalFrameData } from "@/lib/matches/goal-frame";

import type {
  Column,
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
  TVirtualFileSystem,
} from "pdfmake/interfaces";

export interface ReportStatRow {
  label: string;
  value: string;
  emphasis?: boolean;
}

export interface ReportStatBlock {
  title: string;
  rows: ReportStatRow[];
}

export interface ReportLegendItem {
  label: string;
  color: string;
  shape?: "dot" | "line" | "dashed" | "arrow" | "x" | "goal";
  /** Per-category count. Null for informational glyphs (density scale,
   *  shape keys) where a number would be meaningless. */
  count: number | null;
}

export interface MatchReportSection {
  title: string;
  categoryLabel: string;
  eventCount: number;
  image: { dataUrl: string; width: number; height: number };
  stats: ReportStatBlock[];
  legend: ReportLegendItem[];
}

/** One row of a player's numbers table. */
export interface ReportPlayerStatRow {
  label: string;
  attempted: number;
  successful: number | null;
  pct: string | null;
}

export interface ReportPlayerStatGroup {
  title: string;
  rows: ReportPlayerStatRow[];
}

/** Canonical match rating snapshot for one player (see lib/player-ratings). */
export interface ReportPlayerRating {
  value: number;
  bandLabel: string;
  /** e.g. "short cameo" / "minutes unknown" — null when nothing to disclose. */
  note: string | null;
}

/** A dedicated page for one player: numbers, match radar and action map. */
export interface MatchReportPlayerPage {
  name: string;
  jerseyNumber: number | null;
  position: string | null;
  minutes: number | null;
  eventCount: number;
  rating?: ReportPlayerRating | null;
  groups: ReportPlayerStatGroup[];
  radarImage: { dataUrl: string; width: number; height: number } | null;
  mapImage: { dataUrl: string; width: number; height: number } | null;
  mapTitle: string;
}

export interface MatchReportViewModel {
  matchTitle: string;
  dateLabel: string;
  competitionLabel: string;
  venueLabel: string;
  scoreLabel: string | null;
  timeScopeLabel: string;
  totalEvents: number;
  generatedLabel: string;
  filtersNote: string | null;
  fileName: string;
  sections: MatchReportSection[];
  /** Optional per-player pages appended after the map pages. */
  playerPages?: MatchReportPlayerPage[];
  /** Shot placement on the goal frame (3×3 + miss bands), when shots exist. */
  goalFace?: GoalFaceSummary | null;
  /** Per-shot goal-frame bubbles (same data as the app's Goal frame view). */
  goalFrame?: GoalFrameData | null;
}


export interface MatchReportBranding {
  clubName: string;
  theme: string;
  logoDataUrl: string | null;
}

// One restrained print palette for every TeamCore report — the club theme
// colours stay in the app; paper gets the shared design system.
const ACCENT_BY_THEME: Record<string, string> = {
  pitch: PDF.accent,
  midnight: PDF.accent,
  sunset: PDF.accent,
  ocean: PDF.accent,
};

const INK = PDF.ink;
const MUTED = PDF.muted;
const LINE = PDF.line;
const HEADER_FILL = PDF.head;
const WHITE = PDF.paper;

// -- Text sanitization -------------------------------------------------------

// The Roboto build bundled with pdfmake has no arrow glyphs — →, ➜, ←, ↑, ↓
// all print as empty boxes. On-screen strings (map descriptions, legend
// labels, stat names) use real arrows, so swap them for the supported
// look-alikes ‹ › (U+2039 / U+203A) at the PDF boundary.
const PDF_ARROW_MAP: Record<string, string> = {
  "\u2192": "\u203A", // →
  "\u2190": "\u2039", // ←
  "\u2194": "\u2039\u203A", // ↔
  "\u2794": "\u203A", // ➔
  "\u279C": "\u203A", // ➜
  "\u27A1": "\u203A", // ➡
  "\u2191": "^", // ↑
  "\u2193": "v", // ↓
};
const PDF_UNSUPPORTED_RE = /[\u2190-\u21FF\u2790-\u27BF\u2B00-\u2BFF]/g;

function pdfText(s: string): string {
  return s.replace(PDF_UNSUPPORTED_RE, (ch) => PDF_ARROW_MAP[ch] ?? "");
}

// -- Layouts ---------------------------------------------------------------

const metricStripLayout: CustomTableLayout = {
  hLineWidth: () => 0,
  vLineWidth: (i, node) => (i === 0 || i === (node.table.widths?.length ?? 0) ? 0 : 1),
  vLineColor: () => WHITE,
  fillColor: () => "#f8fafc",
  paddingTop: () => 8,
  paddingBottom: () => 8,
  paddingLeft: () => 4,
  paddingRight: () => 4,
};

const mapsTableLayout = (accent: string): CustomTableLayout => ({
  hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5),
  vLineWidth: () => 0,
  hLineColor: (i) => (i <= 1 ? accent : LINE),
  fillColor: (rowIndex) => (rowIndex === 0 ? HEADER_FILL : null),
  paddingTop: () => 4.5,
  paddingBottom: () => 4.5,
  paddingLeft: () => 5,
  paddingRight: () => 5,
});

const statTableLayout: CustomTableLayout = {
  hLineWidth: (i) => (i === 0 ? 0 : 0.5),
  hLineColor: () => LINE,
  vLineWidth: () => 0,
  paddingTop: () => 2.5,
  paddingBottom: () => 2.5,
  paddingLeft: () => 0,
  paddingRight: () => 0,
};

const noLinesLayout: CustomTableLayout = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingTop: () => 1.5,
  paddingBottom: () => 1.5,
  paddingLeft: () => 0,
  paddingRight: () => 0,
};

// -- Building blocks -------------------------------------------------------

function metricCell(value: string, label: string, fontSize = 14): Content {
  return {
    stack: [
      { text: pdfText(value), fontSize, bold: true, alignment: "center", color: INK },
      { text: pdfText(label), fontSize: 7.5, color: MUTED, alignment: "center", margin: [0, 2, 0, 0] },
    ],
  };
}

function statBlockContent(block: ReportStatBlock, accent: string): Content[] {
  // Skip empty blocks — pdfmake rejects a table with an empty body.
  if (block.rows.length === 0) return [];
  return [
    { text: pdfText(block.title), fontSize: 9.5, bold: true, color: INK, margin: [0, 7, 0, 2] },
    {
      table: {
        widths: ["*", "auto"],
        body: block.rows.map((r) => [
          { text: pdfText(r.label), fontSize: 8.5, color: MUTED },
          {
            text: pdfText(r.value),
            fontSize: 8.5,
            bold: true,
            alignment: "right",
            color: r.emphasis ? accent : INK,
          },
        ]),
      },
      layout: statTableLayout,
    },
  ];
}

function legendContent(items: ReportLegendItem[]): Content[] {
  if (!items.length) return [];
  const COLS = 2;
  const rows: ReportLegendItem[][] = [];
  for (let i = 0; i < items.length; i += COLS) rows.push(items.slice(i, i + COLS));
  const body: TableCell[][] = rows.map((row) => {
    const cells: TableCell[] = row.map((it) => ({
      columns: [
        it.shape === "goal"
          ? { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><path d="M6 1 L10 3.5 L10 8.5 L6 11 L2 8.5 L2 3.5 Z" fill="${it.color}" /></svg>`, width: 11, height: 11 }
          : { text: "●", color: it.color, fontSize: 8, width: 11 },
        {
          text: it.count != null ? `${pdfText(it.label)} · ${it.count}` : pdfText(it.label),
          fontSize: 8,
          color: INK,
        },
      ] as Column[],
    }));
    while (cells.length < COLS) cells.push({ text: "" });
    return cells;
  });
  return [
    { text: "Legend", fontSize: 9.5, bold: true, color: INK, margin: [0, 9, 0, 3] },
    {
      table: {
        // Always COLS entries — body rows are padded to COLS cells, so a
        // short first row (a map with a single legend item) must not shrink
        // the widths array, or pdfmake crashes in measureTable
        // ("Cannot set properties of undefined (setting '_minWidth')").
        widths: Array.from({ length: COLS }, () => "*"),
        body,
      },
      layout: noLinesLayout,
    },
  ];
}

// -- Goal face (shot placement) ---------------------------------------------

function goalFaceCell(summary: GoalFaceSummary, p: GoalPlacement): TableCell {
  const c = summary.cells[p];
  const empty = c.shots === 0;
  return {
    stack: [
      {
        text: String(c.shots),
        fontSize: 13,
        bold: true,
        alignment: "center",
        color: empty ? LINE : INK,
      },
      {
        text: empty ? pdfText(GOAL_PLACEMENT_LABEL[p]) : `${c.goals} ${c.goals === 1 ? "goal" : "goals"} · ${c.xg.toFixed(2)} xG`,
        fontSize: 6.5,
        alignment: "center",
        color: empty ? LINE : MUTED,
        margin: [0, 1, 0, 0],
      },
    ],
    fillColor: empty ? undefined : "#f8fafc",
  };
}

function missBandCell(summary: GoalFaceSummary, p: GoalPlacement): Content {
  const c = summary.cells[p];
  return {
    stack: [
      { text: pdfText(GOAL_PLACEMENT_LABEL[p]), fontSize: 7.5, bold: true, alignment: "center", color: MUTED },
      {
        text: c.shots === 0 ? "0" : `${c.shots} · ${c.goals} ${c.goals === 1 ? "goal" : "goals"}`,
        fontSize: 8.5,
        bold: true,
        alignment: "center",
        color: c.shots === 0 ? LINE : INK,
        margin: [0, 1, 0, 0],
      },
    ],
  };
}

/** Native vector 3×3 goal frame + miss bands — crisp in print, no capture. */
function goalFaceContent(summary: GoalFaceSummary, accent: string): Content[] {
  const rows: TableCell[][] = [];
  for (let r = 0; r < 3; r++) {
    rows.push(GOAL_PLACEMENT_CELLS.slice(r * 3, r * 3 + 3).map((p) => goalFaceCell(summary, p)));
  }
  const gridWidth = 240;
  return [
    { text: "Goal Face · Zone Breakdown", fontSize: 11, bold: true, color: INK, margin: [0, 0, 0, 8] },
    { stack: [missBandCell(summary, "over")], margin: [48, 0, 48, 6] },
    {
      columns: [
        { width: 48, stack: [missBandCell(summary, "wide_left")], margin: [0, 18, 0, 0] },
        {
          width: gridWidth,
          stack: [
            {
              table: { widths: ["*", "*", "*"], body: rows },
              layout: {
                hLineWidth: () => 1,
                vLineWidth: () => 1,
                hLineColor: () => accent,
                vLineColor: () => accent,
                paddingTop: () => 7,
                paddingBottom: () => 7,
              },
            },
          ],
        },
        { width: 48, stack: [missBandCell(summary, "wide_right")], margin: [0, 18, 0, 0] },
      ],
    },
    {
      text: pdfText(
        `Seen from the shooter. Each frame cell shows shots, goals and xG. ${summary.total} shots in scope` +
          (summary.untagged > 0
            ? ` — ${summary.untagged} have no placement tagged and are not shown in the grid.`
            : "."),
      ),
      fontSize: 7.5,
      color: MUTED,
      margin: [0, 5, 0, 0],
    },
  ];
}

/** Goal-frame bubble chart (xG-sized), vector SVG — same geometry as the app. */
function goalFrameContent(d: GoalFrameData): Content[] {
  const colors = { frame: "#475569", net: "#cbd5e1", ground: "#64748b", goal: "#dc2626", saved: "#2563eb", blocked: "#d97706", off: "#64748b", text: INK };
  const legendDot = (fill: string, stroke: string, dash = false) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="${fill}" stroke="${stroke}" stroke-width="1.4"${dash ? ' stroke-dasharray="2 1.2"' : ""}/></svg>`,
    width: 10, height: 10,
  });
  return [
    { text: "Goal Frame · Shot Outcomes", fontSize: 11, bold: true, color: INK, margin: [0, 0, 0, 8] },
    { svg: goalFrameSvg(d, colors), width: 360, alignment: "center" },
    {
      columns: [
        { width: "auto", columns: [legendDot(colors.goal, colors.goal), { text: " Goal", fontSize: 8, width: "auto" }] },
        { width: "auto", columns: [legendDot("none", colors.saved), { text: " Saved", fontSize: 8, width: "auto" }] },
        { width: "auto", columns: [legendDot("none", colors.blocked), { text: " Blocked", fontSize: 8, width: "auto" }] },
        { width: "auto", columns: [legendDot("none", colors.off, true), { text: " Off target", fontSize: 8, width: "auto" }] },
        { width: "*", text: pdfText("Bubble size = xG"), fontSize: 8, color: MUTED, alignment: "right" },
      ],
      columnGap: 6,
      margin: [0, 6, 0, 0],
    },
    {
      text: pdfText("Seen from the shooter. Placement is the tagged zone; spot inside a zone is spread for readability."),
      fontSize: 7.5, color: MUTED, margin: [0, 3, 0, 0],
    },
  ];
}

/** One shared numbered header for captured maps and native shot visuals. */
function reportSectionHeader(title: string, detail: string, index: number, accent: string): Content {
  return {
    pageBreak: "before",
    table: {
      widths: ["*", "auto"],
      body: [[
        { text: `${String(index + 1).padStart(2, "0")} · ${pdfText(title)}`, color: WHITE, bold: true, fontSize: 11 },
        { text: pdfText(detail), color: WHITE, fontSize: 8, alignment: "right", margin: [0, 2, 0, 0] },
      ]],
    },
    layout: {
      hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => accent,
      paddingTop: () => 6, paddingBottom: () => 6, paddingLeft: () => 8, paddingRight: () => 8,
    },
  };
}

function hasShotPlacement(vm: MatchReportViewModel): boolean {
  return (vm.goalFrame?.shots.length ?? 0) > 0 || (vm.goalFace?.total ?? 0) > 0;
}

function shotPlacementContent(vm: MatchReportViewModel, accent: string): Content[] {
  if (!hasShotPlacement(vm)) return [];
  const frame = vm.goalFrame;
  const face = vm.goalFace;
  const columns: Column[] = [];
  if (frame && frame.shots.length > 0) columns.push({ width: 360, stack: goalFrameContent(frame) });
  if (face && face.total > 0) {
    const bodyParts = frame ? Object.entries(frame.byBodyPart).map(([key, count]) => ({
      label: BODY_PART_LABEL[key] ?? key, value: String(count),
    })) : [];
    columns.push({ width: "*", stack: [
      ...goalFaceContent(face, accent),
      ...statBlockContent({ title: "Body part · Placed shots", rows: bodyParts }, accent),
    ] });
  }
  return [
    reportSectionHeader("Shot Placement & Finishing Analysis", `${frame?.total ?? face?.total ?? 0} shots in scope`, 0, accent),
    ...(frame && frame.shots.length > 0 ? [{
      table: { widths: ["*", "*", "*", "*"], body: [[
        metricCell(String(frame.goals), "GOALS · PLACED SHOTS"),
        metricCell(frame.xg.toFixed(2), "xG · PLACED SHOTS"),
        metricCell(`${Math.round(frame.onTarget / frame.shots.length * 100)}%`, "ON TARGET · PLACED SHOTS"),
        metricCell(`${frame.shots.length} / ${frame.total}`, "PLACEMENT TAGGED"),
      ]] },
      layout: metricStripLayout, margin: [0, 10, 0, 14],
    } as Content] : []),
    { columns, columnGap: 24, margin: [0, 10, 0, 0], unbreakable: true },
  ];
}

function sectionContent(section: MatchReportSection, index: number, accent: string): Content[] {
  const hasSide = section.stats.length > 0 || section.legend.length > 0;
  const maxW = hasSide ? 470 : 730;
  const maxH = hasSide ? 395 : 425;
  const fit = Math.min(maxW / section.image.width, maxH / section.image.height);
  const w = Math.round(section.image.width * fit);
  const h = Math.round(section.image.height * fit);
  const titleBar = reportSectionHeader(section.title, `${section.eventCount} events · ${section.categoryLabel}`, index, accent);

  const body: Content = hasSide
    ? {
        columns: [
          { width: "auto", stack: [{ image: section.image.dataUrl, width: w, height: h }] },
          {
            width: "*",
            margin: [12, 0, 0, 0],
            stack: [
              ...section.stats
                .filter((b) => b.title !== "Shots by Player")
                .flatMap((b) => statBlockContent(b, accent)),
              ...legendContent(section.legend),
            ],
          },
        ],
        columnGap: 10,
        margin: [0, 10, 0, 0],
      }
    : {
        image: section.image.dataUrl,
        width: w,
        height: h,
        alignment: "center",
        margin: [0, 10, 0, 0],
      };

  const shooters = section.stats.find((b) => b.title === "Shots by Player");
  if (!shooters || shooters.rows.length === 0) return [titleBar, body];

  // Full-width shooter table: player, shots, total xG and the xG of every shot.
  const head = ["Player", "Shots", "Total xG", "xG of each shot"].map((t, i) => ({
    text: t,
    bold: true,
    fontSize: 8.5,
    color: INK,
    alignment: (i === 0 || i === 3 ? "left" : "right") as "left" | "right",
  }));
  const rows = shooters.rows.map((r) => {
    const m = /^(.*) \((.*)\)$/.exec(r.label);
    const name = m ? m[1] : r.label;
    const each = m ? m[2] : "";
    const [shots, xg] = r.value.replace(" xG", "").split(" · ");
    return [
      { text: pdfText(name), fontSize: 8.5, color: INK, bold: true },
      { text: shots ?? "", fontSize: 8.5, color: INK, alignment: "right" as const },
      { text: xg ?? "—", fontSize: 8.5, color: accent, bold: true, alignment: "right" as const },
      { text: pdfText(each), fontSize: 8.5, color: MUTED },
    ];
  });
  const shooterTable: Content = {
    margin: [0, 10, 0, 0],
    unbreakable: rows.length <= 12,
    stack: [
      { unbreakable: true, stack: [
        { text: "Shots by Player — xG per shot", fontSize: 10, bold: true, color: INK, margin: [0, 0, 0, 4] },
      ] },
      {
        table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: ["*", 50, 60, "*"], body: [head, ...rows] },
        layout: {
          hLineWidth: (i: number) => (i === 0 ? 0 : 0.4),
          hLineColor: () => LINE,
          vLineWidth: () => 0,
          fillColor: (i: number) => (i === 0 ? HEADER_FILL : null),
          paddingTop: () => 4,
          paddingBottom: () => 4,
          paddingLeft: () => 6,
          paddingRight: () => 6,
        },
      },
    ],
  };
  return [titleBar, body, shooterTable];
}

// -- Player pages ----------------------------------------------------------

const playerStatTableLayout: CustomTableLayout = {
  hLineWidth: (i) => (i === 0 ? 0 : i === 1 ? 0.8 : 0.4),
  hLineColor: () => LINE,
  vLineWidth: (i) => (i > 1 ? 0.4 : 0),
  vLineColor: () => LINE,
  paddingTop: (i) => (i === 0 ? 5 : 4.5),
  paddingBottom: (i) => (i === 0 ? 5 : 4.5),
  paddingLeft: (i) => (i === 0 ? 0 : 10),
  paddingRight: () => 10,
};

const LOW_VOLUME = 3;

function playerStatTable(group: ReportPlayerStatGroup, accent: string): Content[] {
  if (group.rows.length === 0) return [];
  const body: TableCell[][] = [
    [
      { text: pdfText(group.title), fontSize: 8.5, bold: true, color: INK },
      { text: "Total actions", fontSize: 7.5, bold: true, color: MUTED, alignment: "center" },
      { text: "Successful", fontSize: 7.5, bold: true, color: MUTED, alignment: "center" },
      { text: "Success rate", fontSize: 7.5, bold: true, color: MUTED, alignment: "center" },
    ],
    ...group.rows.map((r): TableCell[] => {
      const tracked = r.successful != null;
      const low = tracked && r.attempted < LOW_VOLUME;
      return [
        { text: pdfText(r.label), fontSize: 8, color: MUTED },
        { text: String(r.attempted), fontSize: 9, bold: true, color: INK, alignment: "center" },
        {
          text: tracked ? String(r.successful) : "—",
          fontSize: 8,
          color: tracked ? INK : LINE,
          alignment: "center",
        },
        {
          text: tracked ? `${r.pct ?? "—"}${low ? "*" : ""}` : "—",
          fontSize: 8,
          color: tracked ? (low ? MUTED : accent) : LINE,
          alignment: "center",
        },
      ];
    }),
  ];
  return [
    {
      table: { widths: ["*", 70, 70, 74], body },
      layout: playerStatTableLayout,
      margin: [0, 0, 0, 10],
    },
  ];
}



function playerPageContent(page: MatchReportPlayerPage, accent: string): Content[] {
  const meta = [
    page.jerseyNumber != null ? `#${page.jerseyNumber}` : null,
    page.position ?? null,
    page.minutes != null ? `${page.minutes}'` : null,
    `${page.eventCount} actions`,
    page.rating
      ? `Rating ${page.rating.value.toFixed(1)} (${page.rating.bandLabel}${page.rating.note ? `, ${page.rating.note}` : ""})`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const titleBar: Content = {
    pageBreak: "before",
    table: {
      widths: ["*", "auto"],
      body: [
        [
          { text: pdfText(page.name), color: WHITE, bold: true, fontSize: 11 },
          { text: pdfText(meta), color: WHITE, fontSize: 8, alignment: "right", margin: [0, 2, 0, 0] },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      fillColor: () => accent,
      paddingTop: () => 6,
      paddingBottom: () => 6,
      paddingLeft: () => 8,
      paddingRight: () => 8,
    },
  };

  const numbers: Content = {
    stack: page.groups.flatMap((g) => playerStatTable(g, accent)),
  };

  const radar: Content[] = page.radarImage
    ? [
        { text: "Match Radar", fontSize: 9.5, bold: true, color: INK, margin: [0, 10, 0, 4] },
        { image: page.radarImage.dataUrl, width: 250, alignment: "center" },
      ]
    : [];

  const visuals: Content[] = page.mapImage
    ? [
        {
          text: pdfText(`${page.mapTitle} — ${page.name}`),
          fontSize: 9.5,
          bold: true,
          color: INK,
          margin: [0, 8, 0, 4],
        },
        { image: page.mapImage.dataUrl, width: 430, alignment: "center" },
      ]
    : [];

  return [
    titleBar,
    ...radar,
    { text: "Player match statistics", fontSize: 10, bold: true, color: INK, margin: [0, 12, 0, 2] },
    {
      text: "Read each row separately. Example: Passes — 38 total actions, 30 successful, 79% success rate. A dash means this action has no success/failure outcome.",
      fontSize: 7.5,
      color: MUTED,
      margin: [0, 0, 0, 3],
    },
    {
      text: "* fewer than 3 attempts — percentage is indicative only.",
      fontSize: 6.5,
      color: MUTED,
      margin: [0, 0, 0, 6],
    },
    numbers,
    ...visuals,
  ];
}


// -- Entry point -----------------------------------------------------------


function mapsTableBody(vm: MatchReportViewModel): TableCell[][] {
  const header: TableCell[] = [
    { text: "#", fontSize: 8.5, bold: true, color: INK },
    { text: "Map", fontSize: 8.5, bold: true, color: INK },
    { text: "Category", fontSize: 8.5, bold: true, color: INK },
    { text: "Events", fontSize: 8.5, bold: true, color: INK, alignment: "right" },
  ];
  const rows: TableCell[][] = vm.sections.map((s, i) => [
    { text: String(i + 1 + (hasShotPlacement(vm) ? 1 : 0)).padStart(2, "0"), fontSize: 8.5, color: MUTED },
    { text: pdfText(s.title), fontSize: 8.5, color: INK },
    { text: pdfText(s.categoryLabel), fontSize: 8.5, color: MUTED },
    { text: String(s.eventCount), fontSize: 8.5, bold: true, color: INK, alignment: "right" },
  ]);
  const shotRow: TableCell[][] = hasShotPlacement(vm) ? [[
    { text: "01", fontSize: 8.5, color: MUTED },
    { text: "Shot Placement & Finishing Analysis", fontSize: 8.5, color: INK },
    { text: "Shooting", fontSize: 8.5, color: MUTED },
    { text: String(vm.goalFrame?.total ?? vm.goalFace?.total ?? 0), fontSize: 8.5, bold: true, color: INK, alignment: "right" },
  ]] : [];
  return [header, ...shotRow, ...rows];
}

function mapsIndexContent(vm: MatchReportViewModel, accent: string): Content {
  const [header, ...rows] = mapsTableBody(vm);
  if (!header) return { text: "" };
  const groups = rows.length > 18
    ? [rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))]
    : [rows];
  return {
    columns: groups.map((group): Column => ({
      width: "*",
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: ["auto", "*", "auto", "auto"],
        body: [header, ...group].map((row) => row.map((cell): TableCell =>
          typeof cell === "object" && cell !== null && !Array.isArray(cell) && "text" in cell && typeof cell.text === "string"
            ? { ...cell, fontSize: groups.length > 1 ? 7.5 : 8.5 } : cell,
        )),
      },
      layout: { ...mapsTableLayout(accent), paddingTop: () => 2.5, paddingBottom: () => 2.5 },
    })),
    columnGap: 20,
  };
}

export async function downloadMatchReportPdf(
  vm: MatchReportViewModel,
  branding: MatchReportBranding,
): Promise<void> {
  const pdfMake = await loadPdfMake();
  const accent = ACCENT_BY_THEME[branding.theme] ?? ACCENT_BY_THEME.pitch;

  const metaLine = pdfText(
    [vm.dateLabel, vm.competitionLabel, vm.venueLabel]
      .filter((p) => p && p !== "—")
      .join("  ·  "),
  );

  const content: Content[] = [
    { text: "Report Scope", fontSize: 11, bold: true, color: INK, margin: [0, 4, 0, 6] },
    {
      table: {
        widths: ["*", "*", "*", "*"],
        body: [
          [
            metricCell(vm.timeScopeLabel, "TIME SCOPE", 11),
            metricCell(String(vm.totalEvents), "EVENTS IN SCOPE"),
            metricCell(String(vm.sections.length), "MAPS INCLUDED"),
            metricCell(vm.generatedLabel, "GENERATED", 9),
          ],
        ],
      },
      layout: metricStripLayout,
    },
    {
      text: pdfText(
        "All maps are direction-normalized: our team attacks left → right in both halves.",
      ),
      fontSize: 8,
      color: MUTED,
      margin: [0, 6, 0, 0],
    },
    ...(vm.filtersNote
      ? ([
          { text: pdfText(vm.filtersNote), fontSize: 8, color: MUTED, margin: [0, 3, 0, 0] },
        ] as Content[])
      : []),
    { text: "Included Maps", fontSize: 11, bold: true, color: INK, margin: [0, 14, 0, 6] },
    mapsIndexContent(vm, accent),
    ...shotPlacementContent(vm, accent),
    ...vm.sections.flatMap((s, i) => sectionContent(s, i + (hasShotPlacement(vm) ? 1 : 0), accent)),
    ...(vm.playerPages ?? []).flatMap((p) => playerPageContent(p, accent)),

  ];

  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [36, 92, 36, 42],
    info: {
      title: pdfText(`${vm.matchTitle} — Match Visualization Report`),
      author: branding.clubName,
    },
    header: (currentPage) => {
      if (currentPage !== 1) {
        return {
          margin: [36, 20, 36, 0],
          columns: [
            { text: pdfText(branding.clubName), fontSize: 8, bold: true, color: MUTED },
            { text: pdfText(vm.matchTitle), fontSize: 8, color: MUTED, alignment: "right" },
          ],
        };
      }
      return {
        margin: [36, 24, 36, 0],
        columns: [
          {
            width: "auto",
            columns: [
              ...(branding.logoDataUrl
                ? ([
                    {
                      image: branding.logoDataUrl,
                      width: 46,
                      margin: [0, 0, 10, 0],
                    },
                  ] as Content[])
                : []),
              {
                width: "auto",
                stack: [
                  { text: pdfText(branding.clubName), fontSize: 16, bold: true, color: INK },
                  {
                    text: "Match Visualization Report",
                    fontSize: 9,
                    color: MUTED,
                    margin: [0, 3, 0, 0],
                  },
                ],
              },
            ],
          },
          {
            width: "*",
            stack: [
              { text: pdfText(vm.matchTitle), fontSize: 14, bold: true, alignment: "right", color: INK },
              ...(metaLine
                ? ([
                    {
                      text: metaLine,
                      fontSize: 8.5,
                      color: MUTED,
                      alignment: "right",
                      margin: [0, 3, 0, 0],
                    },
                  ] as Content[])
                : []),
              ...(vm.scoreLabel
                ? ([
                    {
                      text: pdfText(`Score  ${vm.scoreLabel}`),
                      fontSize: 12,
                      bold: true,
                      color: accent,
                      alignment: "right",
                      margin: [0, 4, 0, 0],
                    },
                  ] as Content[])
                : []),
            ],
          },
        ],
      };
    },
    footer: (currentPage, pageCount) => ({
      margin: [36, 0, 36, 18],
      columns: [
        {
          text: pdfText(
            `${branding.clubName} · Match Visualization Report · ${vm.timeScopeLabel}`,
          ),
          fontSize: 7.5,
          color: MUTED,
        },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          fontSize: 7.5,
          color: MUTED,
          alignment: "right",
        },
      ],
    }),
    content,
  };

  // pdfmake's printer methods return a Promise when no callback is passed.
  // Await it so a layout failure rejects here — and the caller shows the
  // error toast — instead of surfacing as an unhandled rejection AFTER the
  // success toast has already been shown.
  await (pdfMake.createPdf(doc).download(vm.fileName) as unknown as Promise<void>);
}
