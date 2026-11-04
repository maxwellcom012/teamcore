// Match ratings section — season average plus recent form. Presentation
// only: every number comes from perMatchRatings(), which aggregates the
// canonical per-match ratings from @/lib/player-ratings.

import { useMemo } from "react";
import {
  buildPlayerContext,
  type PlayerStatisticsEngine,
  type StatisticFilters,
} from "@/lib/player-statistics";
import {
  averageMatchRating,
  perMatchRatings,
} from "@/lib/player-statistics/calculators/ratings";
import { ratingBand, RATING_BAND_LABEL } from "@/lib/player-ratings";
import { RatingBadge } from "@/components/player-ratings/rating-badge";
import { StatisticsSection } from "./statistics-section";

export interface RatingsSectionProps {
  engine: PlayerStatisticsEngine;
  playerId: string;
  filters: StatisticFilters;
}

export function RatingsSection({ engine, playerId, filters }: RatingsSectionProps) {
  const entries = useMemo(
    () => perMatchRatings(buildPlayerContext(playerId, filters, engine.index)),
    [engine, playerId, filters],
  );
  const average = useMemo(
    () => averageMatchRating(buildPlayerContext(playerId, filters, engine.index)),
    [engine, playerId, filters],
  );

  if (entries.length === 0) {
    return (
      <StatisticsSection
        title="Match Ratings"
        description="Canonical per-match ratings (1.0–10.0), same as the match report."
      >
        <p className="text-sm text-muted-foreground">
          No played matches in the current filter scope.
        </p>
      </StatisticsSection>
    );
  }

  const trend = entries.slice(-5);
  const anyAssumed = entries.some((e) => e.minutesAssumed);

  return (
    <StatisticsSection
      title="Match Ratings"
      description="Canonical per-match ratings (1.0–10.0), same as the match report."
    >
      <div className="flex flex-wrap items-center gap-6 rounded-md border border-border/60 p-4">
        <div className="flex items-center gap-3">
          <RatingBadge
            rating={{
              rating: average,
              band: ratingBand(average),
              lowMinutes: false,
              minutesAssumed: false,
              version: "player-rating-v1",
            }}
          />
          <div>
            <div className="text-sm font-semibold">Season average</div>
            <div className="text-xs text-muted-foreground">
              {RATING_BAND_LABEL[ratingBand(average)]} · minutes-weighted over{" "}
              {entries.length} {entries.length === 1 ? "match" : "matches"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Form (last {trend.length}):</span>
          <div className="flex items-center gap-1.5">
            {trend.map((e) => (
              <RatingBadge
                key={e.matchId}
                size="sm"
                rating={{
                  rating: e.rating,
                  band: ratingBand(e.rating),
                  lowMinutes: e.lowMinutes,
                  minutesAssumed: e.minutesAssumed,
                  version: "player-rating-v1",
                }}
              />
            ))}
          </div>
        </div>
      </div>
      {anyAssumed && (
        <p className="text-xs text-muted-foreground">
          Some matches have no recorded minutes; a full match was assumed for those ratings.
        </p>
      )}
    </StatisticsSection>
  );
}
