// Shared PDF design system for TeamCore reports.
//
// One place for print tokens, typography, page furniture (cover, running
// header, footer), sections, KPI strips, tables, figures and the
// "insufficient data" state. Report builders compose these — they never
// invent their own spacing, colours or pagination rules, and they never
// compute analytics.

import type {
  Content,
  ContentCanvas,
  ContentTable,
  CustomTableLayout,
  StyleDictionary,
  TableCell,
  TDocumentDefinitions,
  TVirtualFileSystem,
} from "pdfmake/interfaces";

// ---------------------------------------------------------------------------
// Tokens — print-optimized translation of the TeamCore language.
// Dark UI surfaces become paper white; ember stays as the single accent.
// ---------------------------------------------------------------------------

export const PDF = {
  // Matches the app design: deep teal ink, gold accent, soft mint surfaces.
  ink: "#16302c",
  inkSoft: "#2f4a45",
  muted: "#5f7671",
  faint: "#93a8a3",
  line: "#dde8e4",
  rule: "#c4d6d0",
  fill: "#f3f8f6",
  head: "#e6f0ec",
  accent: "#b7862c",
  positive: "#1f7a4d",
  negative: "#a8322a",
  paper: "#ffffff",
} as const;

export const A4 = {
  portraitWidth: 595.28,
  landscapeWidth: 841.89,
  /** Side margin used by every TeamCore report. */
  margin: 34,
} as const;

/** Usable content width for a given orientation. */
export function contentWidth(orientation: "portrait" | "landscape" = "portrait"): number {
  const page = orientation === "landscape" ? A4.landscapeWidth : A4.portraitWidth;
  return page - A4.margin * 2;
}

export const pdfStyles: StyleDictionary = {
  h1: { fontSize: 20, bold: true, color: PDF.ink, lineHeight: 1.1 },
  h2: { fontSize: 12.5, bold: true, color: PDF.ink },
  h3: { fontSize: 9.5, bold: true, color: PDF.inkSoft },
  eyebrow: { fontSize: 7.5, bold: true, color: PDF.accent, characterSpacing: 1.1 },
  body: { fontSize: 9, color: PDF.inkSoft, lineHeight: 1.32 },
  small: { fontSize: 7.5, color: PDF.muted, lineHeight: 1.3 },
  note: { fontSize: 7, color: PDF.faint, italics: true },
  kpiValue: { fontSize: 14, bold: true, color: PDF.ink },
  kpiLabel: { fontSize: 6.8, color: PDF.muted, characterSpacing: 0.6 },
  th: { fontSize: 7.5, bold: true, color: PDF.inkSoft, characterSpacing: 0.4 },
  td: { fontSize: 8.5, color: PDF.ink },
  tdMuted: { fontSize: 8.5, color: PDF.muted },
};

export const pdfDefaultStyle = { fontSize: 9, color: PDF.ink, lineHeight: 1.25 };

// ---------------------------------------------------------------------------
// pdfmake loader (lazy, browser only)
// ---------------------------------------------------------------------------

type PdfMakeApi = typeof import("pdfmake/build/pdfmake");

export async function loadPdfMake(): Promise<PdfMakeApi> {
  const mod = await import("pdfmake/build/pdfmake");
  const api = ((mod as unknown as { default?: PdfMakeApi }).default ?? mod) as PdfMakeApi;
  const fontsMod = await import("pdfmake/build/vfs_fonts");
  const vfs = ((fontsMod as unknown as { default?: TVirtualFileSystem }).default ??
    fontsMod) as TVirtualFileSystem;
  if (typeof api.addVirtualFileSystem === "function") api.addVirtualFileSystem(vfs);
  else (api as unknown as { vfs: unknown }).vfs = vfs;
  return api;
}

// ---------------------------------------------------------------------------
// Page furniture
// ---------------------------------------------------------------------------

export interface PdfBranding {
  clubName: string;
  logoDataUrl: string | null;
}

export interface PdfIdentity {
  branding: PdfBranding;
  /** e.g. "Player Comparison Report" */
  reportType: string;
  /** Short line repeated in the running header, e.g. player names. */
  subject: string;
}

/** Thin ember rule used under headings and header bands. */
export function rule(width: number, color: string = PDF.accent, height = 1.6): ContentCanvas {
  return { canvas: [{ type: "rect", x: 0, y: 0, w: width, h: height, color }] };
}

/**
 * Cover block: branding, report type, title, and a two-column meta grid
 * (scope / filters). Kept to the top of page 1 — no full blank cover page,
 * which coaches read as wasted paper.
 */
export function coverBlock(input: {
  identity: PdfIdentity;
  title: string;
  meta: [string, string][];
  filters?: string[];
  width: number;
}): Content {
  const { identity, width } = input;
  const half = Math.ceil(input.meta.length / 2);
  const metaCols: [string, string][][] = [input.meta.slice(0, half), input.meta.slice(half)];

  return {
    stack: [
      {
        columns: [
          identity.branding.logoDataUrl
            ? { image: identity.branding.logoDataUrl, fit: [42, 42], width: 46 }
            : { text: "", width: 0 },
          {
            width: "*",
            stack: [
              { text: identity.branding.clubName.toUpperCase(), style: "eyebrow" },
              { text: input.title, style: "h1", margin: [0, 3, 0, 2] },
              { text: identity.reportType, style: "body", color: PDF.muted },
            ],
          },
        ],
        columnGap: 10,
      },
      { ...rule(width), margin: [0, 10, 0, 8] },
      {
        columns: metaCols.map((col) => ({
          width: "*",
          table: {
            widths: ["auto", "*"],
            body:
              col.length > 0
                ? col.map(([k, v]) => [
                    { text: k, style: "small", margin: [0, 1.5, 12, 1.5] },
                    {
                      text: v,
                      fontSize: 8,
                      bold: true,
                      color: PDF.ink,
                      margin: [0, 1.5, 0, 1.5],
                    },
                  ])
                : [[{ text: "", style: "small" }, { text: "" }]],
          },
          layout: noBorders,
        })),
        columnGap: 18,
      },
      ...(input.filters && input.filters.length > 0
        ? ([
            {
              text: `Filters applied: ${input.filters.join("  ·  ")}`,
              style: "small",
              margin: [0, 6, 0, 0],
            },
          ] as Content[])
        : []),
    ],
    margin: [0, 0, 0, 12],
  };
}

/** Running header — suppressed on page 1, where the cover block sits. */
export function runningHeader(identity: PdfIdentity, width: number) {
  return (currentPage: number): Content => {
    if (currentPage === 1) return { text: "" };
    return {
      margin: [A4.margin, 16, A4.margin, 0],
      stack: [
        {
          columns: [
            {
              text: `${identity.branding.clubName} · ${identity.reportType}`,
              fontSize: 7.5,
              bold: true,
              color: PDF.inkSoft,
            },
            {
              text: identity.subject,
              fontSize: 7.5,
              color: PDF.muted,
              alignment: "right",
            },
          ],
          columnGap: 12,
        },
        { ...rule(width, PDF.line, 0.8), margin: [0, 5, 0, 0] },
      ],
    };
  };
}

export function runningFooter(identity: PdfIdentity, generatedLabel: string) {
  return (currentPage: number, pageCount: number): Content => ({
    margin: [A4.margin, 10, A4.margin, 0],
    columns: [
      { text: generatedLabel, fontSize: 6.8, color: PDF.faint },
      {
        text: `${identity.branding.clubName} · ${identity.reportType}`,
        fontSize: 6.8,
        color: PDF.faint,
        alignment: "center",
      },
      {
        text: `Page ${currentPage} of ${pageCount}`,
        fontSize: 6.8,
        color: PDF.faint,
        alignment: "right",
      },
    ],
    columnGap: 10,
  });
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

/**
 * Section wrapper. The heading and the first body block travel together in an
 * unbreakable stack, so a heading can never be orphaned at a page bottom.
 */
export function section(input: {
  title: string;
  note?: string | null;
  body: Content[];
  width: number;
  pageBreakBefore?: boolean;
}): Content {
  const heading: Content = {
    stack: [
      { text: input.title.toUpperCase(), style: "h2", fontSize: 10.5 },
      { ...rule(input.width, PDF.line, 0.8), margin: [0, 4, 0, 0] },
      ...(input.note
        ? ([{ text: input.note, style: "small", margin: [0, 4, 0, 0] }] as Content[])
        : []),
    ],
    margin: [0, 0, 0, 6],
  };
  const [first, ...rest] = input.body;
  return {
    stack: [
      { stack: first ? [heading, first] : [heading], unbreakable: true },
      ...rest,
    ],
    margin: [0, 0, 0, 12],
    ...(input.pageBreakBefore ? { pageBreak: "before" as const } : {}),
  };
}

export function subheading(text: string): Content {
  return { text: text.toUpperCase(), style: "h3", fontSize: 8, margin: [0, 6, 0, 3] };
}

export function paragraph(text: string): Content {
  return { text, style: "body", margin: [0, 0, 0, 5] };
}

export function bullets(items: string[], ordered = false): Content {
  return ordered
    ? { ol: items, style: "body", margin: [0, 0, 0, 5] }
    : { ul: items, style: "body", margin: [0, 0, 0, 5] };
}

/** Professional empty state — never a zero pretending to be a measurement. */
export function notAvailable(reason: string): Content {
  return {
    table: {
      widths: ["*"],
      body: [
        [
          {
            stack: [
              { text: "Not available", fontSize: 8.5, bold: true, color: PDF.muted },
              { text: reason, style: "small", margin: [0, 1, 0, 0] },
            ],
            margin: [8, 7, 8, 7],
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.6,
      vLineWidth: () => 0.6,
      hLineColor: () => PDF.line,
      vLineColor: () => PDF.line,
      fillColor: () => PDF.fill,
    } as CustomTableLayout,
    margin: [0, 0, 0, 6],
  };
}

// ---------------------------------------------------------------------------
// KPI strip
// ---------------------------------------------------------------------------

export interface Kpi {
  label: string;
  value: string;
  hint?: string | null;
}

export function kpiGrid(items: Kpi[], columns = 4): Content {
  const rows: Kpi[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));

  return {
    stack: rows.map((row) => {
      const cells: TableCell[] = row.map((k) => ({
        stack: [
          { text: k.label.toUpperCase(), style: "kpiLabel" },
          { text: k.value, style: "kpiValue", margin: [0, 2, 0, 0] },
          ...(k.hint ? ([{ text: k.hint, style: "note", margin: [0, 1, 0, 0] }] as Content[]) : []),
        ],
        margin: [7, 6, 7, 6],
      }));
      while (cells.length < columns) cells.push({ text: "" });
      return {
        table: { widths: Array.from({ length: columns }, () => "*" as const), body: [cells] },
        layout: {
          hLineWidth: () => 0.6,
          vLineWidth: () => 0.6,
          hLineColor: () => PDF.line,
          vLineColor: () => PDF.line,
          fillColor: () => PDF.fill,
        } as CustomTableLayout,
        margin: [0, 0, 0, 4],
      } satisfies Content;
    }),
    margin: [0, 0, 0, 6],
  };
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

export const noBorders: CustomTableLayout = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingTop: () => 0,
  paddingBottom: () => 0,
  paddingLeft: () => 0,
  paddingRight: () => 0,
};

export function tableLayout(headerRows = 1): CustomTableLayout {
  return {
    hLineWidth: (i, node) =>
      i === headerRows ? 0.9 : i === 0 || i === node.table.body.length ? 0.6 : 0.4,
    vLineWidth: () => 0,
    hLineColor: (i) => (i === headerRows ? PDF.rule : PDF.line),
    fillColor: (i) => (i < headerRows ? PDF.head : null),
    paddingTop: () => 3.4,
    paddingBottom: () => 3.4,
    paddingLeft: () => 6,
    paddingRight: () => 6,
  };
}

export interface DataColumn {
  header: string;
  width?: string | number;
  align?: "left" | "right" | "center";
}

export interface DataCell {
  text: string;
  emphasis?: boolean;
  tone?: "default" | "positive" | "negative" | "muted";
}

/**
 * Canonical report table: repeated header row on every page, no row split
 * across a page boundary, right-aligned numeric columns, subtle zebra.
 */
export function dataTable(input: {
  columns: DataColumn[];
  rows: DataCell[][];
  zebra?: boolean;
}): Content {
  const head: TableCell[] = input.columns.map((c) => ({
    text: c.header.toUpperCase(),
    style: "th",
    alignment: c.align ?? "left",
  }));

  const body: TableCell[][] = [
    head,
    ...input.rows.map((row) =>
      row.map((cell, i): TableCell => {
        const col = input.columns[i];
        const tone =
          cell.tone === "positive"
            ? PDF.positive
            : cell.tone === "negative"
              ? PDF.negative
              : cell.tone === "muted"
                ? PDF.muted
                : PDF.ink;
        return {
          text: cell.text,
          fontSize: 8.5,
          bold: cell.emphasis === true,
          color: tone,
          alignment: col?.align ?? "left",
        };
      }),
    ),
  ];

  const layout = tableLayout(1);
  const withZebra: CustomTableLayout =
    input.zebra === false
      ? layout
      : {
          ...layout,
          fillColor: (i: number) => (i === 0 ? PDF.head : i % 2 === 0 ? PDF.fill : null),
        };

  const table: ContentTable = {
    table: {
      headerRows: 1,
      keepWithHeaderRows: 1,
      dontBreakRows: true,
      widths: input.columns.map((c) => c.width ?? "auto"),
      body,
    },
    layout: withZebra,
    margin: [0, 0, 0, 8],
  };
  return table;
}

/** Compact label/value list used for profile blocks. */
export function keyValues(rows: [string, string][]): Content {
  return {
    table: {
      widths: ["*", "auto"],
      body: rows.map(([k, v]) => [
        { text: k, style: "small", margin: [0, 2, 0, 2] },
        { text: v, fontSize: 8.5, bold: true, color: PDF.ink, alignment: "right", margin: [0, 2, 0, 2] },
      ]),
    },
    layout: {
      hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
        i === 0 || i === node.table.body.length ? 0 : 0.4,
      vLineWidth: () => 0,
      hLineColor: () => PDF.line,
      paddingTop: () => 1.5,
      paddingBottom: () => 1.5,
      paddingLeft: () => 0,
      paddingRight: () => 0,
    } as CustomTableLayout,
    margin: [0, 0, 0, 6],
  };
}

// ---------------------------------------------------------------------------
// Figures (charts, pitch maps)
// ---------------------------------------------------------------------------

export interface RasterImage {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * A chart/map figure with a title and optional caption. `fit` preserves the
 * aspect ratio, so pitch maps and radars are never stretched.
 */
export function figure(input: {
  title?: string | null;
  image: RasterImage | null;
  maxWidth: number;
  maxHeight: number;
  caption?: string | null;
  unavailable?: string;
}): Content {
  const head = input.title ? [subheading(input.title)] : [];
  if (!input.image) {
    return {
      stack: [
        ...head,
        notAvailable(input.unavailable ?? "Visualization not available for this selection."),
      ],
      margin: [0, 0, 0, 6],
    };
  }
  return {
    stack: [
      ...head,
      {
        image: input.image.dataUrl,
        fit: [input.maxWidth, input.maxHeight],
        alignment: "center",
      },
      ...(input.caption
        ? ([{ text: input.caption, style: "note", alignment: "center", margin: [0, 3, 0, 0] }] as Content[])
        : []),
    ],
    margin: [0, 0, 0, 8],
    unbreakable: true,
  };
}

// ---------------------------------------------------------------------------
// Document assembly
// ---------------------------------------------------------------------------

export function buildDocument(input: {
  identity: PdfIdentity;
  orientation?: "portrait" | "landscape";
  content: Content[];
  generatedLabel: string;
  title: string;
}): TDocumentDefinitions {
  const orientation = input.orientation ?? "portrait";
  const width = contentWidth(orientation);
  return {
    pageSize: "A4",
    pageOrientation: orientation,
    pageMargins: [A4.margin, 46, A4.margin, 34],
    header: runningHeader(input.identity, width),
    footer: runningFooter(input.identity, input.generatedLabel),
    styles: pdfStyles,
    defaultStyle: pdfDefaultStyle,
    info: { title: input.title, author: input.identity.branding.clubName },
    content: input.content,
  };
}

export function generatedLabel(date = new Date()): string {
  return `Generated ${date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}
