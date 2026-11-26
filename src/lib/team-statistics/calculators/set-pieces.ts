// Set pieces at team level.
//
// Only what the analyst actually tagged: corners won/conceded, free kicks,
// throw-ins, goal kicks and penalties. Whether a set piece led to a shot
// requires a tagged link between the restart and the shot; that link does not
// exist in the data model yet, so no set-piece conversion metric is invented
// here — the Data Quality report covers the gap instead.

import { registerTeamStatistic } from "../registry/statistic-registry";
import { countType, opponentEvents, ownEvents } from "./_helpers";
import { canonicalEventId } from "@/lib/matches/shot-resolution";

const SET_PIECE_TYPES = ["corner_won", "free_kick", "throw_in", "goal_kick"];

registerTeamStatistic({
  id: "set_pieces",
  label: "Set Pieces",
  category: "set_piece",
  description: "Tagged restarts in our favour: corners, free kicks, throw-ins, goal kicks, penalties.",
  compute: (ctx) => {
    const own = ownEvents(ctx.events);
    const penalties = new Set(own
      .filter(e => e.event_type === "penalty" || e.event_type === "penalty_won")
      .map(e => JSON.stringify([e.match_id, canonicalEventId(e)])));
    return countType(own, ...SET_PIECE_TYPES) + penalties.size;
  },
});

registerTeamStatistic({
  id: "corners_won",
  label: "Corners Won",
  category: "set_piece",
  compute: (ctx) => countType(ownEvents(ctx.events), "corner_won"),
});

registerTeamStatistic({
  id: "corners_conceded",
  label: "Corners Conceded",
  category: "set_piece",
  compute: (ctx) =>
    ctx.events.filter((e) => e.event_type === "corner_conceded").length +
    countType(opponentEvents(ctx.events), "corner_won"),
});

registerTeamStatistic({
  id: "free_kicks",
  label: "Free Kicks",
  category: "set_piece",
  compute: (ctx) => countType(ownEvents(ctx.events), "free_kick"),
});

registerTeamStatistic({
  id: "throw_ins",
  label: "Throw-ins",
  category: "set_piece",
  compute: (ctx) => countType(ownEvents(ctx.events), "throw_in"),
});

registerTeamStatistic({
  id: "penalties_taken",
  label: "Penalties",
  category: "set_piece",
  compute: (ctx) => countType(ownEvents(ctx.events), "penalty"),
});
