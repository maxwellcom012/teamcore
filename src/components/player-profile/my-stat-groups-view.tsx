// My Stats → grouped personal numbers.
//
// In Possession / Out of Possession / Set Pieces for outfield players, and a
// Goalkeeping-led layout for goalkeepers. Rendering reuses the shared
// PlayerSectionTable so the output style matches the staff analysis pages.

import { useState } from "react";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { BarChart3 } from "lucide-react";
import { PlayerSectionTable } from "@/components/player-analysis/analysis-sections";
import type { DisplayMode } from "@/components/player-analysis/metric-format";
import { cn } from "@/lib/utils";

import { useMyAnalysis } from "./use-my-analysis";
import { buildStatGroups, isGoalkeeper } from "./stat-groups";

export function MyStatGroupsView() {
  const { isLoading, error, refetch, player } = useMyAnalysis();
  const [mode, setMode] = useState<DisplayMode>("total");

  if (isLoading) return <LoadingRows rows={5} />;
  if (error) return <ErrorState message={error.message} reset={refetch} />;
  if (!player) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No match data yet"
        description="Your numbers appear here once you have appeared in a tagged match."
      />
    );
  }

  const groups = buildStatGroups(player);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {player.matches} matches · {player.minutes} minutes
          {isGoalkeeper(player) ? " · Goalkeeper" : player.position ? ` · ${player.position}` : ""}
        </p>
        <div className="flex rounded-md border p-0.5" role="group" aria-label="Display mode">
          {(
            [
              ["total", "Total"],
              ["per90", "Per 90"],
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

      {groups.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Nothing tagged for you yet"
          description="Your actions appear here as soon as your matches are analysed."
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {groups.map((g) => (
            <PlayerSectionTable key={g.key} label={g.label} values={g.values} mode={mode} />
          ))}
        </div>
      )}
    </div>
  );
}
