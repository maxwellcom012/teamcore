import { registerReportSection } from "../core/report-registry";

// Set pieces section — pure composition over set-piece related findings /
// insights / metrics if they are present. No calculations, no thresholds.

const SET_PIECE_METRICS = [
  "set_piece_frequency",
  "corner_frequency",
  "free_kick_frequency",
  "throw_in_frequency",
  "set_piece_goals",
  "set_piece_shots",
];

const SET_PIECE_FINDINGS = ["set_piece_style", "set_piece_threat"];
const SET_PIECE_INSIGHTS = ["set_piece.insight"];

registerReportSection({
  id: "set_pieces",
  title: "Set Pieces",
  category: "set_pieces",
  order: 70,
  priority: 70,
  requiresMetrics: SET_PIECE_METRICS,
  requiresFindings: SET_PIECE_FINDINGS,
  requiresInsights: SET_PIECE_INSIGHTS,
  evaluate: (ctx) => {
    const findings = SET_PIECE_FINDINGS.map((id) => ctx.getFinding(id)).filter(
      (f): f is NonNullable<typeof f> => Boolean(f),
    );
    const insights = SET_PIECE_INSIGHTS.map((id) => ctx.getInsight(id)).filter(
      (i): i is NonNullable<typeof i> => Boolean(i),
    );
    const hasAnyMetric = SET_PIECE_METRICS.some((id) => ctx.hasMetric(id));

    if (findings.length === 0 && insights.length === 0 && !hasAnyMetric) return null;

    const summary =
      findings[0]?.summary ??
      insights[0]?.summary ??
      "Set-piece activity observed in this match.";

    return {
      id: "set_pieces",
      title: "Set Pieces",
      category: "set_pieces",
      order: 70,
      summary,
      profiles: [],
      strengths: findings.map((f) => f.title),
      weaknesses: insights.map((i) => i.summary),
      recommendations: insights.map((i) => i.recommendation),
      metrics: SET_PIECE_METRICS.filter((id) => ctx.hasMetric(id)),
      findings: findings.map((f) => f.id),
      insights: insights.map((i) => i.id),
    };
  },
});
