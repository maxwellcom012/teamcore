// My Stats → My Individual Analysis.
//
// The exact IndividualCard the coaching staff reads (radar, profile summary,
// key statistics, expected goals, heatmap, form, event maps → video), but bound
// to the signed-in player only: no picker, no teammates, no comparison.

import { useState } from "react";
import { UserRound } from "lucide-react";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { IndividualCard } from "@/components/player-analysis/individual-card";
import type { DisplayMode } from "@/components/player-analysis/metric-format";
import { cn } from "@/lib/utils";

import { useMyAnalysis } from "./use-my-analysis";

export function MyIndividualAnalysis() {
  const { isLoading, error, refetch, player, template, scores, engine, dataset } =
    useMyAnalysis();
  const [mode, setMode] = useState<DisplayMode>("per90");

  if (isLoading) return <LoadingRows rows={6} />;
  if (error) return <ErrorState message={error.message} reset={refetch} />;
  if (!player || !template || !dataset) {
    return (
      <EmptyState
        icon={UserRound}
        title="No analysis yet"
        description="Your individual analysis appears once one of your matches has been tagged."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <div className="flex rounded-md border p-0.5" role="group" aria-label="Display mode">
          {(
            [
              ["per90", "Per 90"],
              ["total", "Total"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={cn(
                "rounded px-3 py-1 text-xs font-medium transition-colors",
                mode === key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <IndividualCard
        player={player}
        template={template}
        scores={scores}
        mode={mode}
        dataset={dataset}
        matches={engine?.scope.matches ?? []}
      />
    </div>
  );
}
