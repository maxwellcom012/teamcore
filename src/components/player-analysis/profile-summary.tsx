// Player Analysis — analytical profile block: descriptive summary, Key
// Strengths and Development Areas. Presentation only; every claim, its wording
// and its drill-down target come from lib/player-analysis/core/profile.ts.

import { ArrowUpRight, Info, Minus, TrendingDown, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { MetricDrilldown, PlayerProfile, ProfileInsight } from "@/lib/player-analysis";

/** Subtle data-confidence chip; hovering explains the reason. */
export function ConfidenceIndicator({ profile }: { profile: PlayerProfile }) {
  const label =
    profile.confidence === "sufficient"
      ? "Position cohort"
      : profile.confidence === "limited_sample"
        ? "Limited sample"
        : "No cohort benchmark";
  return (
    <TooltipProvider delayDuration={150}>
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex cursor-help items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
            profile.confidence === "sufficient"
              ? "text-muted-foreground"
              : "border-amber-500/40 text-amber-600 dark:text-amber-400",
          )}
        >
          <Info className="h-3 w-3" />
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[280px] text-xs">{profile.confidenceNote}</TooltipContent>
    </Tooltip>
    </TooltipProvider>
  );
}

function InsightRow({
  insight,
  tone,
  onOpenMap,
}: {
  insight: ProfileInsight;
  tone: "strength" | "development";
  onOpenMap?: (d: MetricDrilldown) => void;
}) {
  const Icon = tone === "strength" ? TrendingUp : TrendingDown;
  return (
    <li className="flex items-start gap-2 rounded-md border bg-muted/20 px-2.5 py-2">
      <Icon
        className={cn(
          "mt-0.5 h-3.5 w-3.5 shrink-0",
          tone === "strength" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {insight.categoryLabel}
        </p>
        <p className="text-xs leading-snug">{insight.text}</p>
        <p className="text-[10px] tabular-nums text-muted-foreground">{insight.evidence}</p>
      </div>
      {insight.drilldown && onOpenMap && (
        <Button
          size="sm"
          variant="ghost"
          className="h-6 shrink-0 px-1.5 text-[10px]"
          onClick={() => onOpenMap(insight.drilldown!)}
        >
          View events
          <ArrowUpRight className="ml-0.5 h-3 w-3" />
        </Button>
      )}
    </li>
  );
}

export function ProfileSummary({
  profile,
  onOpenMap,
}: {
  profile: PlayerProfile;
  onOpenMap?: (d: MetricDrilldown) => void;
}) {
  const empty = profile.strengths.length === 0 && profile.developments.length === 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-sm leading-snug text-foreground">{profile.summary}</p>
        <ConfidenceIndicator profile={profile} />
      </div>

      {empty ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Minus className="h-3.5 w-3.5" />
          No strengths or development areas are claimed in this scope — see the confidence note.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Key Strengths
            </p>
            {profile.strengths.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No axis reaches the cohort strength threshold in this scope.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {profile.strengths.map((i) => (
                  <InsightRow
                    key={i.metricId}
                    insight={i}
                    tone="strength"
                    onOpenMap={onOpenMap}
                  />
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Development Areas
            </p>
            {profile.developments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No reliably tagged axis sits below the cohort threshold in this scope.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {profile.developments.map((i) => (
                  <InsightRow
                    key={i.metricId}
                    insight={i}
                    tone="development"
                    onOpenMap={onOpenMap}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
