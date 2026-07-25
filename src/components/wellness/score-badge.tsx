import { Badge } from "@/components/ui/badge";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";

export function scoreBand(
  score: number | null | undefined,
  thresholds: { green: number; amber: number } = { green: 75, amber: 50 },
): "green" | "amber" | "red" | null {
  if (score === null || score === undefined) return null;
  if (score < thresholds.amber) return "red";
  if (score < thresholds.green) return "amber";
  return "green";
}

const META = {
  green: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  amber: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  red: "bg-red-500/15 text-red-600 border-red-500/30",
} as const;

export function ScoreBadge({
  score,
  thresholds,
}: {
  score: number | null;
  thresholds?: { green: number; amber: number };
}) {
  const band = scoreBand(score, thresholds);
  if (band === null) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={META[band]}>
      {score}
    </Badge>
  );
}

export function BandBadge({ band }: { band: "green" | "amber" | "red" | null }) {
  if (band === null) return <span className="text-sm text-muted-foreground">—</span>;
  const labels = { green: "Green", amber: "Amber", red: "Red" };
  return (
    <Badge variant="outline" className={META[band]}>
      {labels[band]}
    </Badge>
  );
}

const RISK_LABEL = {
  green: "Low Risk",
  amber: "Moderate Risk",
  red: "High Risk",
} as const;

export function riskFromBand(
  band: "green" | "amber" | "red" | null,
): "low" | "moderate" | "high" | null {
  if (band === null) return null;
  if (band === "green") return "low";
  if (band === "amber") return "moderate";
  return "high";
}

export function RiskBadge({ band }: { band: "green" | "amber" | "red" | null }) {
  if (band === null) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={META[band]}>
      {RISK_LABEL[band]}
    </Badge>
  );
}

export type TrendDirection = "improving" | "stable" | "declining" | null;

const TREND_META: Record<
  Exclude<TrendDirection, null>,
  { label: string; className: string; Icon: typeof ArrowUpRight }
> = {
  improving: {
    label: "Improving",
    className: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
    Icon: ArrowUpRight,
  },
  stable: {
    label: "Stable",
    className: "bg-slate-500/15 text-slate-600 border-slate-500/30",
    Icon: ArrowRight,
  },
  declining: {
    label: "Declining",
    className: "bg-red-500/15 text-red-600 border-red-500/30",
    Icon: ArrowDownRight,
  },
};

export function TrendBadge({ trend }: { trend: TrendDirection }) {
  if (trend === null) return <span className="text-sm text-muted-foreground">—</span>;
  const meta = TREND_META[trend];
  const Icon = meta.Icon;
  return (
    <Badge variant="outline" className={`gap-1 ${meta.className}`}>
      <Icon className="h-3 w-3" />
      {meta.label}
    </Badge>
  );
}

/** Compute a trend by comparing recent-7d avg vs previous-7d avg. */
export function computeTrend(
  recent7: number | null,
  prev7: number | null,
  threshold = 3,
): TrendDirection {
  if (recent7 === null || prev7 === null) return null;
  const delta = recent7 - prev7;
  if (delta > threshold) return "improving";
  if (delta < -threshold) return "declining";
  return "stable";
}
