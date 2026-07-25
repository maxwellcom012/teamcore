// Participation-family calculators. Derived purely from participation rows.

import { registerStatistic } from "../registry/statistic-registry";

registerStatistic({
  id: "matches_played",
  label: "Matches Played",
  category: "participation",
  per90: false,
  compute: (ctx) => ctx.participations.length,
});

registerStatistic({
  id: "starts",
  label: "Starts",
  category: "participation",
  per90: false,
  compute: (ctx) => ctx.participations.filter((p) => p.is_starter).length,
});

registerStatistic({
  id: "substitute_appearances",
  label: "Substitute Appearances",
  category: "participation",
  per90: false,
  // A substitute appearance = came on from the bench AND actually played
  // (minute_out > minute_in or unbounded).
  compute: (ctx) =>
    ctx.participations.filter((p) => {
      if (p.is_starter) return false;
      const end = p.minute_out ?? Infinity;
      return end > p.minute_in;
    }).length,
});

registerStatistic({
  id: "minutes_played",
  label: "Minutes Played",
  category: "participation",
  per90: false,
  unit: "min",
  compute: (ctx) => ctx.totalMinutes,
});

registerStatistic({
  id: "minutes_per_match",
  label: "Minutes Per Match",
  category: "participation",
  per90: false,
  unit: "min",
  compute: (ctx) => {
    const n = ctx.participations.length;
    return n === 0 ? 0 : ctx.totalMinutes / n;
  },
});
