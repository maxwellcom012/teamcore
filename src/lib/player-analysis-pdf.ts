// Player Analysis PDF reports — client-side pdfmake renderer (lazy-loaded),
// built entirely on the shared TeamCore PDF design system (@/lib/pdf-design).
//
// Three report types:
//  - Individual Player Report  — exactly one player (A4 portrait).
//  - Player Comparison Report  — two or more players (portrait up to 3
//    players, landscape from 4 so wide tables are never squeezed).
//  - Squad Analysis Cards      — A4 landscape contact sheet.
//
// This module renders only. Every number comes from the player-analysis
// engine, reliability rules come from the shared display formatter, and
// strengths / development areas come from buildPlayerProfile — nothing is
// recomputed, estimated or invented here.

import type { Content } from "pdfmake/interfaces";

import type {
  MetricDefinition,
  MetricValue,
  PlayerAnalysis,
  PositionTemplate,
  RadarScore,
} from "@/lib/player-analysis";
import { buildPlayerProfile, METRICS, templateForPosition } from "@/lib/player-analysis";
import { seriesColors } from "@/components/radar/colors";
import type { DisplayMode } from "@/components/player-analysis/metric-format";
import { displayText, displayValue, fmt, fmtInt } from "@/components/player-analysis/metric-format";
import { playerSections, SECTION_ORDER } from "@/components/player-analysis/analysis-sections";
import {
  buildDocument,
  bullets,
  contentWidth,
  coverBlock,
  dataTable,
  figure,
  generatedLabel,
  keyValues,
  kpiGrid,
  loadPdfMake,
  notAvailable,
  paragraph,
  section,
  subheading,
  type DataCell,
  type Kpi,
  type PdfBranding,
  type PdfIdentity,
  type RasterImage,
} from "@/lib/pdf-design";

export type AnalysisPdfBranding = PdfBranding;

/** Scope shown on the cover of every player report. */
export interface AnalysisReportScope {
  label: string;
  /** Human-readable active filters, already resolved by the UI. */
  filters: string[];
  matchCount: number;
}

const MODE_LABEL: Record<DisplayMode, string> = {
  per90: "Per 90 minutes",
  total: "Totals",
};

function modeSuffix(mode: DisplayMode, m: MetricValue | undefined): string {
  if (!m) return "";
  if (m.kind === "percent") return " %";
  if (m.kind === "value") return m.unit ? ` ${m.unit}` : "";
  return mode === "per90" ? " /90" : "";
}

function safeFileName(text: string): string {
  return text.replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "report";
}

function identityOf(branding: AnalysisPdfBranding, reportType: string, subject: string): PdfIdentity {
  return { branding, reportType, subject };
}

function scopeMeta(
  scope: AnalysisReportScope,
  mode: DisplayMode,
  extra: [string, string][] = [],
): [string, string][] {
  return [
    ["Scope", scope.label],
    ["Matches in scope", String(scope.matchCount)],
    ["Value basis", MODE_LABEL[mode]],
    ...extra,
  ];
}

const RELIABILITY_NOTE =
  "Values marked “—” are not measurable in this scope: the metric has no attempts, or outcome tagging for that event family is incomplete across the dataset. A “*” marks a percentage below the documented minimum sample.";


/** pdfmake needs hex; the on-screen radar palette is authored in HSL. */
function hslToHex(hsl: string): string {
  const m = /hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)/i.exec(hsl);
  if (!m) return hsl;
  const h = Number(m[1]) / 360;
  const sat = Number(m[2]) / 100;
  const l = Number(m[3]) / 100;
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = sat * Math.min(l, 1 - l);
    const v = l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Colour key matching the captured radar series. */
function radarLegend(players: PlayerAnalysis[], palette: Record<string, string>): Content {
  return {
    // Stacked keys wrap long names and remain inside the page for large squads.
    stack: players.map((p) => ({
      columns: [
        {
          width: 10,
          canvas: [
            {
              type: "rect",
              x: 0,
              y: 2,
              w: 7,
              h: 7,
              color: hslToHex(palette[p.playerId] ?? "hsl(210, 90%, 55%)"),
            },
          ],
        },
        { width: "*", text: p.name, style: "body", margin: [0, 0, 0, 4] },
      ],
    })),
    margin: [0, 4, 0, 8],
  };
}

// ---------------------------------------------------------------------------
// Shared blocks
// ---------------------------------------------------------------------------

function profileBlock(player: PlayerAnalysis, template: PositionTemplate, scores: RadarScore[]): Content {
  const scored = scores.filter((s) => s.score != null);
  const avg = scored.length > 0 ? scored.reduce((s, r) => s + (r.score ?? 0), 0) / scored.length : null;
  return keyValues([
    ["Position", player.position ?? "Not recorded"],
    ["Interpretation template", template.label],
    ["Shirt number", player.jerseyNumber == null ? "—" : String(player.jerseyNumber)],
    ["Matches / starts", `${player.matches} / ${player.starts}`],
    ["Minutes played", fmtInt(player.minutes)],
    ["Minutes per match", player.minutesPerMatch == null ? "—" : fmt(player.minutesPerMatch, 0)],
    ["Average radar score", avg == null ? "—" : fmt(avg, 0)],
  ]);
}

function kpisFor(player: PlayerAnalysis, template: PositionTemplate, mode: DisplayMode): Kpi[] {
  return template.key.slice(0, 8).map((id) => {
    const m = player.metrics[id];
    return {
      label: `${m?.label ?? id}${modeSuffix(mode, m)}`,
      value: displayText(m, mode),
      hint: null,
    };
  });
}

function findingsBlock(
  player: PlayerAnalysis,
  template: PositionTemplate,
  scores: RadarScore[],
  width: number,
): Content {
  const profile = buildPlayerProfile(player, template, scores);
  const body: Content[] = [paragraph(profile.summary)];

  if (profile.strengths.length > 0) {
    body.push(subheading("Strengths"));
    body.push(bullets(profile.strengths.map((i) => `${i.metricLabel} — ${i.text} (${i.evidence})`)));
  }
  if (profile.developments.length > 0) {
    body.push(subheading("Development areas"));
    body.push(
      bullets(profile.developments.map((i) => `${i.metricLabel} — ${i.text} (${i.evidence})`)),
    );
  }
  if (profile.strengths.length === 0 && profile.developments.length === 0) {
    body.push(
      notAvailable(
        "No axis separates far enough from the position cohort in this scope to support a strength or development claim.",
      ),
    );
  }
  body.push({ text: profile.confidenceNote, style: "small", margin: [0, 2, 0, 0] });

  return section({ title: "Executive summary", body, width });
}

function radarTable(scores: RadarScore[]): Content {
  const rows: DataCell[][] = scores.map((s) => [
    { text: s.label },
    { text: s.score == null ? "—" : fmt(s.score, 0), align: undefined, emphasis: true } as DataCell,
    { text: s.score == null ? "Not benchmarked" : `${s.basis === "cohort" ? "Squad cohort" : "Reference ceiling"}${s.lowSample ? " · low sample" : ""}`, tone: "muted" },
  ]);
  return dataTable({
    columns: [
      { header: "Radar axis", width: "*" },
      { header: "Score (0–100)", width: "auto", align: "right" },
      { header: "Basis", width: "auto" },
    ],
    rows,
  });
}

function sectionTables(player: PlayerAnalysis, mode: DisplayMode): Content[] {
  return playerSections(player).map((sec) =>
    dataTable({
      columns: [
        { header: sec.label, width: "*" },
        { header: mode === "per90" ? "Per 90" : "Total", width: 70, align: "right" },
      ],
      rows: sec.values.map((v): DataCell[] => [
        { text: v.label },
        { text: displayText(v, mode), emphasis: true },
      ]),
    }),
  );
}

// ---------------------------------------------------------------------------
// Individual Player Report — exactly one player
// ---------------------------------------------------------------------------

export interface IndividualReportInput {
  player: PlayerAnalysis;
  radar: RadarScore[];
  mode: DisplayMode;
  scope: AnalysisReportScope;
  radarImage: RasterImage | null;
  heatmapImage: RasterImage | null;
  branding: AnalysisPdfBranding;
}

export async function downloadIndividualAnalysisPdf(input: IndividualReportInput) {
  const pdfMake = await loadPdfMake();
  const { player, radar, mode, scope, branding } = input;
  const template = templateForPosition(player.position);
  const width = contentWidth("portrait");
  const identity = identityOf(branding, "Individual Player Report", player.name);

  const content: Content[] = [
    coverBlock({
      identity,
      title: player.name,
      meta: scopeMeta(scope, mode, [
        ["Position", player.position ?? "Not recorded"],
        ["Minutes", fmtInt(player.minutes)],
      ]),
      filters: scope.filters,
      width,
    }),
    findingsBlock(player, template, radar, width),
    section({
      title: "Player profile & key indicators",
      body: [
        {
          columns: [
            { width: 200, stack: [subheading("Profile"), profileBlock(player, template, radar)] },
            {
              width: "*",
              stack: [subheading("Key indicators"), kpiGrid(kpisFor(player, template, mode), 3)],
            },
          ],
          columnGap: 16,
        },
      ],
      width,
    }),
    section({
      title: `${template.label} radar`,
      note: "Normalized 0–100 against the squad cohort under the active filters.",
      body: [
        {
          columns: [
            {
              width: 250,
              stack: [
                figure({
                  image: input.radarImage,
                  maxWidth: 240,
                  maxHeight: 230,
                  unavailable: "Radar could not be rendered for this selection.",
                }),
              ],
            },
            { width: "*", stack: [radarTable(radar)] },
          ],
          columnGap: 14,
        },
      ],
      width,
    }),
    section({
      title: "Detailed statistics",
      note: RELIABILITY_NOTE,
      body: sectionTables(player, mode),
      width,
      pageBreakBefore: true,
    }),
    section({
      title: "Touch distribution",
      note: "Own-team direction normalized: the player attacks left to right.",
      body: [
        figure({
          image: input.heatmapImage,
          maxWidth: width,
          maxHeight: 300,
          caption:
            input.heatmapImage && player.events.length > 0
              ? `${player.events.length} located actions in scope.`
              : null,
          unavailable:
            "No located actions in this scope — a touch map would show nothing measurable.",
        }),
      ],
      width,
    }),
  ];

  const doc = buildDocument({
    identity,
    orientation: "portrait",
    content,
    generatedLabel: generatedLabel(),
    title: `${player.name} — Individual Player Report`,
  });
  pdfMake.createPdf(doc).download(`${safeFileName(player.name)}_individual_report.pdf`);
}

// ---------------------------------------------------------------------------
// Player Comparison Report — two or more players
// ---------------------------------------------------------------------------

export interface ComparisonReportInput {
  players: PlayerAnalysis[];
  mode: DisplayMode;
  scope: AnalysisReportScope;
  branding: AnalysisPdfBranding;
  /** Shared-template radar scores per player id (from the on-screen radar). */
  radarScores: Map<string, RadarScore[]>;
  /** Rasterized multi-series comparison radar, when available. */
  radarImage: RasterImage | null;
  /** Per-player touch maps, keyed by player id. */
  radarPalette?: Record<string, string>;
  heatmapImages: Map<string, RasterImage>;
  /** Label of the shared radar template used on screen. */
  templateLabel: string;
}

interface ComparisonRow {
  def: MetricDefinition;
  cells: DataCell[];
  bestIndex: number;
  worstIndex: number;
}

/** Rank one metric across players using only already-displayed values. */
function compareRow(
  def: MetricDefinition,
  players: PlayerAnalysis[],
  mode: DisplayMode,
): ComparisonRow | null {
  const texts = players.map((p) => displayText(p.metrics[def.id], mode));
  const values = players.map((p, i) => {
    if (texts[i] === "—") return null;
    const m = p.metrics[def.id];
    return m ? displayValue(m, mode) : null;
  });
  if (values.every((v) => v == null)) return null;

  const nums = values.filter((v): v is number => v != null);
  const comparable = nums.length >= 2;
  const best = comparable ? (def.lowerIsBetter ? Math.min(...nums) : Math.max(...nums)) : null;
  const worst = comparable ? (def.lowerIsBetter ? Math.max(...nums) : Math.min(...nums)) : null;
  const bestIndex = best != null && best !== worst ? values.findIndex((v) => v === best) : -1;
  const worstIndex = worst != null && best !== worst ? values.findIndex((v) => v === worst) : -1;

  const cells: DataCell[] = players.map((_, i) => ({
    text: texts[i]!,
    emphasis: i === bestIndex,
    tone: i === bestIndex ? "positive" : texts[i] === "—" ? "muted" : "default",
  }));

  return { def, cells, bestIndex, worstIndex };
}

export async function downloadComparisonAnalysisPdf(input: ComparisonReportInput) {
  const pdfMake = await loadPdfMake();
  const { players, mode, scope, branding } = input;
  const orientation: "portrait" | "landscape" = players.length >= 4 ? "landscape" : "portrait";
  const width = contentWidth(orientation);
  const names = players.map((p) => p.name);
  const identity = identityOf(branding, "Player Comparison Report", names.join(" · "));

  // ---- comparison rows per section (ranking of displayed values only) ----
  const sections = SECTION_ORDER.map((sec) => {
    const defs = METRICS.filter((m) => m.section === sec.key);
    const rows = defs
      .map((def) => compareRow(def, players, mode))
      .filter((r): r is ComparisonRow => r !== null);
    return { ...sec, rows };
  }).filter((s) => s.rows.length > 0);

  const leadCount = new Map<string, number>();
  let rankedMetrics = 0;
  for (const sec of sections) {
    for (const r of sec.rows) {
      if (r.bestIndex < 0) continue;
      rankedMetrics++;
      const id = players[r.bestIndex]!.playerId;
      leadCount.set(id, (leadCount.get(id) ?? 0) + 1);
    }
  }

  // ---- executive summary (existing analytics only) ----
  const summaryBody: Content[] = [
    paragraph(
      `Comparison of ${players.length} players across ${scope.matchCount} match${scope.matchCount === 1 ? "" : "es"} in scope, on a ${MODE_LABEL[mode].toLowerCase()} basis. ` +
        `${rankedMetrics} metric${rankedMetrics === 1 ? "" : "s"} had at least two measurable values and could be ranked; metrics that are unavailable or unreliably tagged for a player are left unranked rather than filled with a zero.`,
    ),
    dataTable({
      columns: [
        { header: "Player", width: "*" },
        { header: "Position", width: "auto" },
        { header: "Matches", width: "auto", align: "right" },
        { header: "Minutes", width: "auto", align: "right" },
        { header: "Metrics led", width: "auto", align: "right" },
        { header: "Sample", width: "auto" },
      ],
      rows: players.map((p): DataCell[] => {
        const lows = Object.values(p.metrics).filter((m) => m.lowSample === true).length;
        return [
          { text: p.name, emphasis: true },
          { text: p.position ?? "Not recorded", tone: "muted" },
          { text: String(p.matches) },
          { text: fmtInt(p.minutes) },
          { text: String(leadCount.get(p.playerId) ?? 0) },
          {
            text:
              p.minutes < 180
                ? "Limited minutes"
                : lows > 0
                  ? `${lows} low-sample rate${lows === 1 ? "" : "s"}`
                  : "Sufficient",
            tone: p.minutes < 180 ? "negative" : lows > 0 ? "muted" : "default",
          },
        ];
      }),
    }),
  ];

  // Per-player supported strengths / development areas.
  const perPlayerFindings: Content[] = [];
  for (const p of players) {
    const tpl = templateForPosition(p.position);
    const prof = buildPlayerProfile(p, tpl, input.radarScores.get(p.playerId) ?? []);
    const items: string[] = [
      ...prof.strengths.map((i) => `Strength — ${i.metricLabel}: ${i.evidence}`),
      ...prof.developments.map((i) => `Development — ${i.metricLabel}: ${i.evidence}`),
    ];
    perPlayerFindings.push({
      stack: [
        subheading(`${p.name} · ${tpl.label}`),
        items.length > 0
          ? bullets(items)
          : notAvailable("No cohort-supported strength or development claim in this scope."),
      ],
      unbreakable: true,
      margin: [0, 0, 0, 4],
    });
  }

  const content: Content[] = [
    coverBlock({
      identity,
      title: "Player Comparison",
      meta: scopeMeta(scope, mode, [
        ["Players compared", String(players.length)],
        ["Radar template", input.templateLabel],
      ]),
      filters: scope.filters,
      width,
    }),
    { text: names.join("  ·  "), style: "body", bold: true, margin: [0, 0, 0, 10] },
    section({ title: "Executive summary", body: summaryBody, width }),
    section({
      title: "Comparison radar",
      note: `${input.templateLabel} template · normalized 0–100 against the squad cohort. * Low sample or incomplete outcome tagging; count axes are scored per 90 minutes.`,
      body: [
        {
          // Keep the figure with its key instead of orphaning the legend.
          unbreakable: true,
          stack: [
            figure({
              image: input.radarImage,
              maxWidth: orientation === "landscape" ? 420 : 330,
              maxHeight: 300,
              unavailable: "Comparison radar could not be rendered for this selection.",
            }),
            radarLegend(players, input.radarPalette ?? seriesColors(players.map((p) => p.playerId))),
          ],
        },
        dataTable({
          columns: [
            { header: "Radar axis", width: "*" },
            ...players.map((p) => ({ header: p.name, width: "auto", align: "right" as const })),
          ],
          rows: (() => {
            const axes = input.radarScores.get(players[0]!.playerId) ?? [];
            return axes.map((axis, idx): DataCell[] => {
              const vals = players.map(
                (p) => input.radarScores.get(p.playerId)?.[idx]?.score ?? null,
              );
              const nums = vals.filter((v): v is number => v != null);
              const best = nums.length >= 2 ? Math.max(...nums) : null;
              return [
                { text: axis.label },
                ...vals.map((v, i): DataCell => ({
                  text: v == null ? "—" : fmt(v, 0),
                  emphasis: v != null && v === best,
                  tone: v == null ? "muted" : v === best ? "positive" : "default",
                })),
              ];
            });
          })(),
        }),
      ],
      width,
      pageBreakBefore: true,
    }),
    ...sections.map((sec, i) =>
      section({
        title: sec.label,
        note: i === 0 ? RELIABILITY_NOTE : null,
        body: [
          dataTable({
            columns: [
              { header: "Metric", width: "*" },
              ...players.map((p) => ({ header: p.name, width: "auto", align: "right" as const })),
            ],
            rows: sec.rows.map((r) => [{ text: r.def.label }, ...r.cells]),
          }),
        ],
        width,
        pageBreakBefore: i === 0,
      }),
    ),
    section({
      title: "Supported strengths & development areas",
      note: "Derived from the shared player profile engine — only cohort-benchmarked, reliably tagged axes qualify.",
      body: perPlayerFindings,
      width,
      pageBreakBefore: true,
    }),
    section({
      title: "Touch distribution",
      note: "Own-team direction normalized: every player attacks left to right.",
      body: (() => {
        const cards = players.map((p) => ({
          width: "*" as const,
          stack: [
            figure({
              title: p.name,
              image: input.heatmapImages.get(p.playerId) ?? null,
              // Must stay inside the column (page width / perRow minus the gap),
              // otherwise the pitch bleeds off the right page edge.
              maxWidth: orientation === "landscape" ? 220 : 228,
              maxHeight: 170,
              caption: `${p.events.length} located actions`,
              unavailable: "No located actions in this scope.",
            }),

          ],
        }));
        const rows: Content[] = [];
        const perRow = orientation === "landscape" ? 3 : 2;
        for (let i = 0; i < cards.length; i += perRow) {
          const chunk = cards.slice(i, i + perRow);
          while (chunk.length < perRow) chunk.push({ width: "*", stack: [] });
          rows.push({ columns: chunk, columnGap: 12, margin: [0, 0, 0, 6] });
        }
        return rows;
      })(),
      width,
      pageBreakBefore: true,
    }),
  ];

  const doc = buildDocument({
    identity,
    orientation,
    content,
    generatedLabel: generatedLabel(),
    title: `Player Comparison Report — ${names.join(", ")}`,
  });
  pdfMake
    .createPdf(doc)
    .download(`player_comparison_${players.length}_${safeFileName(names.join("-")).slice(0, 60)}.pdf`);
}

// ---------------------------------------------------------------------------
// Squad Analysis Cards — landscape contact sheet
// ---------------------------------------------------------------------------

export interface SquadCardsReportInput {
  players: PlayerAnalysis[];
  mode: DisplayMode;
  scope: AnalysisReportScope;
  radarImages: Map<string, RasterImage>;
  branding: AnalysisPdfBranding;
}

export async function downloadSquadCardsPdf(input: SquadCardsReportInput) {
  const pdfMake = await loadPdfMake();
  const { players, mode, scope, branding } = input;
  const width = contentWidth("landscape");
  const identity = identityOf(branding, "Squad Analysis Cards", `${players.length} players`);

  const card = (p: PlayerAnalysis): Content => {
    const tpl = templateForPosition(p.position);
    const img = input.radarImages.get(p.playerId) ?? null;
    return {
      table: {
        widths: ["*"],
        body: [
          [
            {
              stack: [
                {
                  columns: [
                    {
                      width: "*",
                      stack: [
                        { text: p.name, fontSize: 11, bold: true },
                        {
                          text: `${p.position ?? "Not recorded"} · ${tpl.label}`,
                          style: "small",
                        },
                      ],
                    },
                    {
                      width: "auto",
                      stack: [
                        { text: `${p.matches} matches`, style: "small", alignment: "right" },
                        {
                          text: `${fmtInt(p.minutes)} minutes`,
                          style: "small",
                          alignment: "right",
                        },
                      ],
                    },
                  ],
                  margin: [0, 0, 0, 4],
                },
                {
                  columns: [
                    img
                      ? { image: img.dataUrl, fit: [140, 125], width: 145 }
                      : { width: 145, stack: [notAvailable("No radar")] },
                    {
                      width: "*",
                      stack: [
                        keyValues(
                          tpl.key.slice(0, 6).map((id): [string, string] => {
                            const m = p.metrics[id];
                            return [
                              `${m?.label ?? id}${modeSuffix(mode, m)}`,
                              displayText(m, mode),
                            ];
                          }),
                        ),
                      ],
                    },
                  ],
                  columnGap: 10,
                },
              ],
              margin: [8, 8, 8, 4],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.6,
        vLineWidth: () => 0.6,
        hLineColor: () => "#e2e8f0",
        vLineColor: () => "#e2e8f0",
      },
    };
  };

  const content: Content[] = [
    coverBlock({
      identity,
      title: "Squad Analysis Cards",
      meta: scopeMeta(scope, mode, [["Players", String(players.length)]]),
      filters: scope.filters,
      width,
    }),
  ];

  for (let i = 0; i < players.length; i += 4) {
    const chunk = players.slice(i, i + 4);
    const rows: Content[] = [];
    for (let r = 0; r < 2; r++) {
      const pair = chunk.slice(r * 2, r * 2 + 2);
      if (pair.length === 0) break;
      const cols = pair.map((p) => ({ width: "*", stack: [card(p)] }));
      if (cols.length === 1) cols.push({ width: "*", stack: [] });
      rows.push({ columns: cols, columnGap: 12, margin: [0, 0, 0, 12] });
    }
    content.push({
      stack: rows,
      ...(i > 0 ? { pageBreak: "before" as const } : {}),
    });
  }

  const doc = buildDocument({
    identity,
    orientation: "landscape",
    content,
    generatedLabel: generatedLabel(),
    title: "Squad Analysis Cards",
  });
  pdfMake.createPdf(doc).download("squad_analysis_cards.pdf");
}
