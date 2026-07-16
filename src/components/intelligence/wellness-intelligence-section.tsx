import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  HeartPulse,
  Minus,
  Moon,
  Sparkles,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type {
  WellnessBreakdown,
  WellnessCategory,
  WellnessIntelligence,
  WellnessRiskFlag,
} from "@/lib/wellness-intelligence.shared";

const CATEGORY_META: Record<
  WellnessCategory | "readiness",
  { label: string; higherIsBetter: boolean }
> = {
  sleep: { label: "Sleep", higherIsBetter: true },
  fatigue: { label: "Fatigue", higherIsBetter: false },
  soreness: { label: "Muscle soreness", higherIsBetter: false },
  stress: { label: "Stress", higherIsBetter: false },
  mood: { label: "Mood", higherIsBetter: true },
  readiness: { label: "Readiness (derived)", higherIsBetter: true },
};

function scoreTone(score: number): { label: string; className: string } {
  if (score >= 75)
    return { label: "Healthy", className: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" };
  if (score >= 50)
    return { label: "Monitor", className: "bg-amber-500/15 text-amber-700 border-amber-500/30" };
  return { label: "At risk", className: "bg-destructive/15 text-destructive border-destructive/30" };
}

function TrendIcon({
  direction,
}: {
  direction: WellnessIntelligence["trend"]["direction"];
}) {
  if (direction === "improving")
    return <ArrowUpRight className="h-4 w-4 text-emerald-600" />;
  if (direction === "declining")
    return <ArrowDownRight className="h-4 w-4 text-destructive" />;
  return <Minus className="h-4 w-4 text-muted-foreground" />;
}

function BreakdownBar({
  category,
  value,
}: {
  category: WellnessCategory | "readiness";
  value: number | null;
}) {
  const meta = CATEGORY_META[category];
  const isReadiness = category === "readiness";
  // Bar always visualises "how good": for inverted categories, invert.
  let pct = 0;
  if (value !== null) {
    if (isReadiness) pct = Math.max(0, Math.min(100, (value / 5) * 100));
    else if (meta.higherIsBetter) pct = ((value - 1) / 4) * 100;
    else pct = ((5 - value) / 4) * 100;
    pct = Math.max(0, Math.min(100, pct));
  }
  const denom = isReadiness ? "5" : "5";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{meta.label}</span>
        <span className="tabular-nums font-medium">
          {value === null ? "—" : `${value.toFixed(1)} / ${denom}`}
        </span>
      </div>
      <Progress value={value === null ? 0 : pct} className="h-1.5" />
    </div>
  );
}

const SEVERITY_STYLES: Record<
  WellnessRiskFlag["severity"],
  { label: string; className: string }
> = {
  high: { label: "High", className: "bg-destructive text-destructive-foreground border-transparent" },
  medium: {
    label: "Medium",
    className: "bg-amber-500/15 text-amber-700 border border-amber-500/30",
  },
  low: {
    label: "Low",
    className: "bg-sky-500/15 text-sky-700 border border-sky-500/30",
  },
};

function FlagRow({ flag }: { flag: WellnessRiskFlag }) {
  const sev = SEVERITY_STYLES[flag.severity];
  const Icon =
    flag.key === "POOR_SLEEP"
      ? Moon
      : flag.key === "HIGH_FATIGUE"
        ? Flame
        : flag.key === "DECLINING_TREND"
          ? ArrowDownRight
          : AlertTriangle;
  return (
    <div className="flex items-start gap-3 rounded-md border border-border/60 bg-background/60 p-3">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <Badge className={sev.className}>{sev.label}</Badge>
          <span className="text-sm font-medium">{flag.label}</span>
        </div>
        <p className="text-xs text-muted-foreground">{flag.detail}</p>
      </div>
    </div>
  );
}

export function WellnessIntelligenceSection({
  data,
  isLoading,
  error,
}: {
  data: WellnessIntelligence | undefined;
  isLoading: boolean;
  error?: Error | null;
}) {
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <HeartPulse className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm">Wellness intelligence</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">Loading…</CardContent>
      </Card>
    );
  }
  if (error) {
    return (
      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <HeartPulse className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm">Wellness intelligence</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-destructive">{error.message}</CardContent>
      </Card>
    );
  }
  if (!data) return null;

  const tone = scoreTone(data.score);
  const breakdown: Array<{ cat: WellnessCategory | "readiness"; v: number | null }> = [
    { cat: "sleep", v: data.breakdown.sleep },
    { cat: "fatigue", v: data.breakdown.fatigue },
    { cat: "soreness", v: data.breakdown.soreness },
    { cat: "stress", v: data.breakdown.stress },
    { cat: "mood", v: data.breakdown.mood },
    { cat: "readiness", v: data.breakdown.readiness },
  ];

  const hasData = data.sample_size_7d > 0;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {/* Card 1: Score + trend */}
      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <HeartPulse className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm">Wellness score (7d)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!hasData ? (
            <p className="text-xs text-muted-foreground">
              No submissions in the last 7 days.
            </p>
          ) : (
            <>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-semibold tabular-nums">{data.score}</span>
                <span className="text-sm text-muted-foreground">/ 100</span>
                <Badge className={`ml-auto ${tone.className}`}>{tone.label}</Badge>
              </div>
              <Progress value={data.score} className="h-2" />
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Trend vs prior 7d</span>
                <span className="flex items-center gap-1 font-medium">
                  <TrendIcon direction={data.trend.direction} />
                  <span className="capitalize">{data.trend.direction}</span>
                  <span className="tabular-nums text-muted-foreground">
                    ({data.trend.delta7d > 0 ? "+" : ""}
                    {data.trend.delta7d.toFixed(1)})
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Red-flag days (7d)</span>
                <span
                  className={`tabular-nums font-medium ${
                    data.red_flag_days >= 3
                      ? "text-destructive"
                      : data.red_flag_days > 0
                        ? "text-amber-600"
                        : ""
                  }`}
                >
                  {data.red_flag_days}
                </span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Based on {data.sample_size_7d} submission{data.sample_size_7d === 1 ? "" : "s"}.
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Card 2: Breakdown */}
      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm">Category breakdown (7d avg)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!hasData ? (
            <p className="text-xs text-muted-foreground">No answers to average yet.</p>
          ) : (
            <>
              {breakdown.map((b) => (
                <BreakdownBar key={b.cat} category={b.cat} value={b.v} />
              ))}
              <p className="text-[11px] italic text-muted-foreground">
                Bars visualise "better" side of each metric.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Card 3: Risk flags */}
      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm">Wellness risk flags</CardTitle>
          <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
            Advisory
          </span>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {data.risk_flags.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active wellness risk flags.
            </p>
          ) : (
            <BreakdownRule flags={data.risk_flags} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BreakdownRule({ flags }: { flags: WellnessRiskFlag[] }) {
  return (
    <>
      {flags.map((f) => (
        <FlagRow key={f.key} flag={f} />
      ))}
      <p className="mt-1 text-[11px] italic text-muted-foreground">
        Rule-based advisory. Decisions remain with medical &amp; coaching staff.
      </p>
    </>
  );
}
