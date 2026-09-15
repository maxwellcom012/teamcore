// Wellness report — client-side PDF renderer (pdfmake, lazy-loaded so the
// main bundle stays lean). Consumes the pure view model from
// wellness-report.shared.ts and triggers a browser download.

import { PDF } from "@/lib/pdf-design";

import type {
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
  TVirtualFileSystem,
} from "pdfmake/interfaces";
import {
  formatSeriesDate,
  type WellnessBand,
  type WellnessReportViewModel,
} from "@/lib/wellness-report.shared";

export interface WellnessReportBranding {
  clubName: string;
  theme: string;
  logoDataUrl: string | null;
}

// Shared print accent (see @/lib/pdf-design) — one palette across reports.
const ACCENT_BY_THEME: Record<string, string> = {
  pitch: PDF.accent,
  midnight: PDF.accent,
  sunset: PDF.accent,
  ocean: PDF.accent,
};

const BAND_STYLE: Record<WellnessBand, { fill: string; text: string; label: string }> = {
  green: { fill: "#dcfce7", text: "#166534", label: "Green" },
  amber: { fill: "#fef3c7", text: "#92400e", label: "Amber" },
  red: { fill: "#fee2e2", text: "#991b1b", label: "Red" },
};

const INK = PDF.ink;
const MUTED = PDF.muted;
const LINE = PDF.line;
const HEADER_FILL = PDF.head;

/**
 * Load an image URL and convert it to a PNG data URL. pdfmake only embeds
 * png/jpeg, so webp/svg club logos must pass through a canvas first.
 * Returns null on any failure — the report still renders without a logo.
 */
export async function fetchLogoDataUrl(url: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("logo load failed"));
      img.src = url;
    });
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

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

function fmt(v: number | null): string {
  return v === null ? "—" : String(v);
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function metricCell(value: string, label: string, color: string = INK): Content {
  return {
    stack: [
      { text: value, fontSize: 15, bold: true, alignment: "center", color },
      { text: label, fontSize: 7.5, color: MUTED, alignment: "center", margin: [0, 2, 0, 0] },
    ],
  };
}

const metricStripLayout: CustomTableLayout = {
  hLineWidth: () => 0,
  vLineWidth: (i, node) => (i === 0 || i === (node.table.widths?.length ?? 0) ? 0 : 1),
  vLineColor: () => "#ffffff",
  fillColor: () => "#f8fafc",
  paddingTop: () => 8,
  paddingBottom: () => 8,
  paddingLeft: () => 4,
  paddingRight: () => 4,
};

const playersTableLayout = (accent: string): CustomTableLayout => ({
  hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5),
  vLineWidth: () => 0,
  hLineColor: (i) => (i <= 1 ? accent : LINE),
  fillColor: (rowIndex) => (rowIndex === 0 ? HEADER_FILL : null),
  paddingTop: () => 5,
  paddingBottom: () => 5,
  paddingLeft: () => 5,
  paddingRight: () => 5,
});

export async function downloadWellnessReportPdf(
  vm: WellnessReportViewModel,
  branding: WellnessReportBranding,
): Promise<void> {
  const pdfMake = await loadPdfMake();
  const accent = ACCENT_BY_THEME[branding.theme] ?? ACCENT_BY_THEME.pitch;
  const landscape = vm.questions.length > 6;
  const contentWidth = landscape ? 762 : 515; // A4 minus 40pt side margins

  const generatedAt = new Date().toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const s = vm.summary;
  const isDaily = vm.mode === "daily";

  // -- Header ---------------------------------------------------------------
  const header: Content = {
    columns: [
      branding.logoDataUrl
        ? { image: branding.logoDataUrl, fit: [54, 54], width: 54 }
        : { text: "", width: 0 },
      {
        width: "*",
        margin: [branding.logoDataUrl ? 12 : 0, 2, 0, 0],
        stack: [
          { text: branding.clubName, fontSize: 18, bold: true, color: INK },
          { text: "Wellness Report", fontSize: 12, bold: true, color: accent, margin: [0, 2, 0, 0] },
          { text: vm.range.label, fontSize: 10, color: MUTED, margin: [0, 2, 0, 0] },
        ],
      },
      {
        width: "auto",
        margin: [0, 2, 0, 0],
        stack: [
          { text: "Generated", fontSize: 8, color: MUTED, alignment: "right" },
          { text: generatedAt, fontSize: 9, color: INK, alignment: "right" },
        ],
      },
    ],
    columnGap: 8,
  };

  const rule: Content = {
    canvas: [{ type: "rect", x: 0, y: 0, w: contentWidth, h: 2.5, color: accent }],
    margin: [0, 10, 0, 4],
  };

  const sectionTitle = (text: string): Content => ({
    text,
    fontSize: 12,
    bold: true,
    color: INK,
    margin: [0, 14, 0, 6],
  });

  // -- Summary strip ----------------------------------------------------------
  const metrics: Content[] = [
    metricCell(fmt(s.avg_score), isDaily ? "Team avg score" : "Avg score"),
    metricCell(String(s.players), "Players"),
    metricCell(String(s.submissions), isDaily ? "Submitted" : "Submissions"),
    isDaily && s.missing !== null
      ? metricCell(String(s.missing), "Missing", s.missing > 0 ? "#b45309" : INK)
      : metricCell(String(vm.daily_series.length), "Days covered"),
    {
      stack: [
        {
          alignment: "center",
          fontSize: 15,
          bold: true,
          text: [
            { text: String(s.green), color: BAND_STYLE.green.text },
            { text: " / ", color: MUTED },
            { text: String(s.amber), color: BAND_STYLE.amber.text },
            { text: " / ", color: MUTED },
            { text: String(s.red), color: BAND_STYLE.red.text },
          ],
        },
        {
          text: "Green / Amber / Red",
          fontSize: 7.5,
          color: MUTED,
          alignment: "center",
          margin: [0, 2, 0, 0],
        },
      ],
    },
  ];

  const metricStrip: Content = {
    table: {
      widths: metrics.map(() => "*"),
      body: [metrics],
    },
    layout: metricStripLayout,
  };

  // -- Answer averages --------------------------------------------------------
  const averagesTable: Content = {
    table: {
      headerRows: 1,
      widths: ["*", "auto", "auto"],
      body: [
        [
          { text: "Question", style: "th" },
          { text: "Average", style: "th", alignment: "center" },
          { text: "Scale", style: "th", alignment: "center" },
        ],
        ...vm.question_averages.map((q): TableCell[] => [
          { text: q.label, fontSize: 9 },
          { text: fmt(q.average), fontSize: 9, bold: true, alignment: "center" },
          { text: q.scale, fontSize: 9, color: MUTED, alignment: "center" },
        ]),
      ],
    },
    layout: "lightHorizontalLines",
  };

  // -- Players table ----------------------------------------------------------
  const headerRow: TableCell[] = [
    { text: "#", style: "th" },
    { text: "Player", style: "th" },
    { text: "Pos", style: "th", alignment: "center" },
    ...(isDaily ? [] : [{ text: "Subs", style: "th", alignment: "center" } as TableCell]),
    ...vm.questions.map(
      (q) => ({ text: truncate(q.label, 18), style: "th", alignment: "center" }) as TableCell,
    ),
    { text: "Score", style: "th", alignment: "center" },
    { text: "Band", style: "th", alignment: "center" },
  ];

  const widths: Array<string | number> = [
    "auto",
    "*",
    "auto",
    ...(isDaily ? [] : ["auto"]),
    ...vm.questions.map(() => "auto"),
    "auto",
    "auto",
  ];

  const bodyRows: TableCell[][] = vm.player_rows.map((r) => {
    const bandCell: TableCell = r.band
      ? {
          text: BAND_STYLE[r.band].label,
          fillColor: BAND_STYLE[r.band].fill,
          color: BAND_STYLE[r.band].text,
          bold: true,
          fontSize: 8.5,
          alignment: "center",
        }
      : { text: "—", alignment: "center", color: MUTED, fontSize: 9 };
    return [
      { text: r.jersey_number !== null ? String(r.jersey_number) : "—", fontSize: 9, color: MUTED },
      { text: r.full_name, fontSize: 9, bold: true },
      { text: r.primary_position ?? "—", fontSize: 9, color: MUTED, alignment: "center" },
      ...(isDaily
        ? []
        : ([
            { text: String(r.submissions_count), fontSize: 9, alignment: "center" },
          ] as TableCell[])),
      ...vm.questions.map(
        (q): TableCell => ({
          text: fmt(r.question_values[q.id] ?? null),
          fontSize: 9,
          alignment: "center",
        }),
      ),
      { text: fmt(r.score), fontSize: 9, bold: true, alignment: "center" },
      bandCell,
    ];
  });

  const playersTable: Content = {
    table: {
      headerRows: 1,
      widths,
      body: [headerRow, ...bodyRows],
    },
    layout: playersTableLayout(accent),
  };

  // -- Assemble ---------------------------------------------------------------
  const content: Content[] = [
    header,
    rule,
    sectionTitle("Summary"),
    metricStrip,
    sectionTitle("Answer averages"),
    averagesTable,
    sectionTitle(isDaily ? "Player answers" : "Player averages"),
    playersTable,
  ];

  if (!isDaily && vm.daily_series.length > 0) {
    content.push(sectionTitle("Daily team average"), {
      table: {
        headerRows: 1,
        widths: ["*", "auto", "auto"],
        body: [
          [
            { text: "Date", style: "th" },
            { text: "Submissions", style: "th", alignment: "center" },
            { text: "Team avg score", style: "th", alignment: "center" },
          ],
          ...vm.daily_series.map((d): TableCell[] => [
            { text: formatSeriesDate(d.date), fontSize: 9 },
            { text: String(d.submissions), fontSize: 9, alignment: "center" },
            { text: fmt(d.avg_score), fontSize: 9, bold: true, alignment: "center" },
          ]),
        ],
      },
      layout: "lightHorizontalLines",
    });
  }

  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: landscape ? "landscape" : "portrait",
    pageMargins: [40, 48, 40, 56],
    info: {
      title: `${branding.clubName} — Wellness Report — ${vm.range.span}`,
      author: branding.clubName,
      subject: "Wellness report",
    },
    defaultStyle: { font: "Roboto", fontSize: 9, color: INK },
    styles: {
      th: { fontSize: 8.5, bold: true, color: "#334155" },
    },
    footer: (currentPage, pageCount): Content => ({
      columns: [
        { text: branding.clubName, fontSize: 8, color: MUTED },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          fontSize: 8,
          color: MUTED,
          alignment: "right",
        },
      ],
      margin: [40, 8, 40, 0],
    }),
    content,
  };

  const filename = isDaily
    ? `wellness-report-daily-${vm.range.from}.pdf`
    : `wellness-report-${vm.mode}-${vm.range.from}_to_${vm.range.to}.pdf`;

  pdfMake.createPdf(doc).download(filename);
}
