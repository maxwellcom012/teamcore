// Team-level statistics for tagged action types that previously produced no
// team number at all: assists, chances created, offsides, fouls won and
// goalkeeper claims.
//
// Nothing is inferred here. Each statistic is a straight count of the tag the
// analyst recorded, so an action that exists in the timeline always shows up in
// the team analysis instead of silently disappearing.

import { registerTeamStatistic } from "../registry/statistic-registry";
import { countType, ownEvents } from "./_helpers";

registerTeamStatistic({
  id: "assists",
  label: "Assists",
  category: "creation",
  description: "Tagged assist actions. Matches where assists were not tagged show fewer.",
  compute: (ctx) => countType(ownEvents(ctx.events), "assist"),
});

registerTeamStatistic({
  id: "chances_created",
  label: "Chances Created",
  category: "creation",
  description: "Tagged chance-created actions, counted exactly as recorded.",
  compute: (ctx) => countType(ownEvents(ctx.events), "chance_created"),
});

registerTeamStatistic({
  id: "offsides",
  label: "Offsides",
  category: "attacking",
  compute: (ctx) => countType(ownEvents(ctx.events), "offside"),
});

registerTeamStatistic({
  id: "fouls_won",
  label: "Fouls Won",
  category: "attacking",
  compute: (ctx) => countType(ownEvents(ctx.events), "foul_won"),
});

registerTeamStatistic({
  id: "goals_conceded_tagged",
  label: "Goals Conceded (tagged)",
  category: "defensive",
  description:
    "Conceded-goal actions recorded during tagging. The official Goals Against comes from the match score.",
  compute: (ctx) => countType(ctx.events.filter((e) => e.event_type === "conceded_goal")),
});

registerTeamStatistic({
  id: "goalkeeper_claims",
  label: "Goalkeeper Claims",
  category: "goalkeeping",
  description: "Tagged claims (catching or gathering the ball) by our goalkeeper.",
  compute: (ctx) => countType(ownEvents(ctx.events), "claim"),
});
