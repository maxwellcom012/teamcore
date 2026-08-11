// Match visualization report — client-side PDF renderer (pdfmake,
// lazy-loaded so the main bundle stays lean). Page 1 carries the club
// header (logo left; match title, date, competition and score right) plus
// a scope summary and the list of included maps; every selected map then
// gets its own landscape page with the rasterized stage image — captured
// from the live SVG (see report-capture.tsx) so the printed maps match
// the app pixel-for-pixel — and the same analysis numbers the on-screen
// Analysis Panel shows.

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

/** A dedicated page for one player: numbers, match radar and action map. */
export interface MatchReportPlayerPage {
  name: string;
  jerseyNumber: number | null;
  position: string | null;
  minutes: number | null;
  eventCount: number;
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
}


export interface MatchReportBranding {
  clubName: string;
  theme: string;
  logoDataUrl: string | null;
}

const ACCENT_BY_THEME: Record<string, string> = {
  pitch: "#16a34a",
  midnight: "#7c3aed",
  sunset: "#ea580c",
  ocean: "#0284c7",
};

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const HEADER_FILL = "#f1f5f9";
const WHITE = "#ffffff";

type PdfMakeApi = typeof import("pdfmake/build/pdfmake");

async function loadPdfMake(): Promise<PdfMakeApi> {
  const mod = await import("pdfmake/build/pdfmake");
  const api = ((mod as unknown as { default?: PdfMakeApi }).default ?? mod) as PdfMakeApi;
  const fontsMod = await import("pdfmake/build/vfs_fonts");
  const vfs = (
    (fontsMod as unknown as { default?: TVirtualFileSystem }).default ?? fontsMod
  ) as TVirtualFileSystem;
  api.addVirtualFileSystem(vfs);
  return api;
}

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
        { text: "●", color: it.color, fontSize: 8, width: 11 },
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

function sectionContent(section: MatchReportSection, index: number, accent: string): Content[] {
  const hasSide = section.stats.length > 0 || section.legend.length > 0;
  const maxW = hasSide ? 470 : 730;
  const maxH = hasSide ? 395 : 425;
  const fit = Math.min(maxW / section.image.width, maxH / section.image.height);
  const w = Math.round(section.image.width * fit);
  const h = Math.round(section.image.height * fit);
  const num = String(index + 1).padStart(2, "0");

  const titleBar: Content = {
    pageBreak: "before",
    table: {
      widths: ["*", "auto"],
      body: [
        [
          { text: `${num} · ${pdfText(section.title)}`, color: WHITE, bold: true, fontSize: 11 },
          {
            text: `${section.eventCount} events · ${pdfText(section.categoryLabel)}`,
            color: WHITE,
            fontSize: 8,
            alignment: "right",
            margin: [0, 2, 0, 0],
          },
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

  const body: Content = hasSide
    ? {
        columns: [
          { width: "auto", stack: [{ image: section.image.dataUrl, width: w, height: h }] },
          {
            width: "*",
            margin: [12, 0, 0, 0],
            stack: [
              ...section.stats.flatMap((b) => statBlockContent(b, accent)),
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

  return [titleBar, body];
}

// -- Player pages ----------------------------------------------------------

const playerStatTableLayout: CustomTableLayout = {
  hLineWidth: (i) => (i === 1 ? 0.6 : i === 0 ? 0 : 0.4),
  hLineColor: () => LINE,
  vLineWidth: () => 0,
  paddingTop: () => 3.5,
  paddingBottom: () => 3.5,
  paddingLeft: (i) => (i === 0 ? 0 : 6),
  paddingRight: () => 0,
};

const LOW_VOLUME = 3;

function playerStatTable(group: ReportPlayerStatGroup, accent: string): Content[] {
  if (group.rows.length === 0) return [];
  const body: TableCell[][] = [
    [
      { text: pdfText(group.title), fontSize: 8.5, bold: true, color: INK },
      { text: "Attempted", fontSize: 7, bold: true, color: MUTED, alignment: "right" },
      { text: "Successful", fontSize: 7, bold: true, color: MUTED, alignment: "right" },
      { text: "Success %", fontSize: 7, bold: true, color: MUTED, alignment: "right" },
    ],
    ...group.rows.map((r): TableCell[] => {
      const tracked = r.successful != null;
      const low = tracked && r.attempted < LOW_VOLUME;
      return [
        { text: pdfText(r.label), fontSize: 8, color: MUTED },
        { text: String(r.attempted), fontSize: 8.5, bold: true, color: INK, alignment: "right" },
        {
          text: tracked ? String(r.successful) : "—",
          fontSize: 8,
          color: tracked ? INK : LINE,
          alignment: "right",
        },
        {
          text: tracked ? `${r.pct ?? "—"}${low ? "*" : ""}` : "—",
          fontSize: 8,
          color: tracked ? (low ? MUTED : accent) : LINE,
          alignment: "right",
        },
      ];
    }),
  ];
  return [
    {
      table: { widths: ["*", 46, 48, 50], body },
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

  const half = Math.ceil(page.groups.length / 2);
  const numbers: Content = {
    columns: [
      {
        width: "*",
        stack: page.groups.slice(0, half).flatMap((g) => playerStatTable(g, accent)),
      },
      {
        width: "*",
        stack: page.groups.slice(half).flatMap((g) => playerStatTable(g, accent)),
      },
    ],
    columnGap: 12,
  };

  const radar: Content[] = page.radarImage
    ? [
        { text: "Match Radar", fontSize: 9.5, bold: true, color: INK, margin: [0, 0, 0, 4] },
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
    {
      columns: [
        { width: 300, stack: [...radar] },
        {
          width: "*",
          stack: [
            { text: "Numbers", fontSize: 9.5, bold: true, color: INK, margin: [0, 0, 0, 2] },
            {
              text: "Att. = attempted · Succ. = successful · “—” = outcome not tracked for this action",
              fontSize: 6.5,
              color: MUTED,
              margin: [0, 0, 0, 5],
            },
            numbers,
          ],
        },

      ],
      columnGap: 14,
      margin: [0, 10, 0, 0],
    },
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
    { text: String(i + 1).padStart(2, "0"), fontSize: 8.5, color: MUTED },
    { text: pdfText(s.title), fontSize: 8.5, color: INK },
    { text: pdfText(s.categoryLabel), fontSize: 8.5, color: MUTED },
    { text: String(s.eventCount), fontSize: 8.5, bold: true, color: INK, alignment: "right" },
  ]);
  return [header, ...rows];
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
    {
      table: {
        widths: ["auto", "*", "auto", "auto"],
        body: mapsTableBody(vm),
      },
      layout: mapsTableLayout(accent),
    },
    ...vm.sections.flatMap((s, i) => sectionContent(s, i, accent)),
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
