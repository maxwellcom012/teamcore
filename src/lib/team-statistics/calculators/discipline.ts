// Discipline at team level: cards we received and cards shown against the
// opponent in situations involving us. Cards carry no result, so they are pure
// counts of what the analyst tagged — nothing is inferred from fouls.

import { registerTeamStatistic } from "../registry/statistic-registry";
import { countType, opponentEvents, ownEvents } from "./_helpers";

const OWN_CARDS = ["yellow_card", "red_card", "second_yellow"] as const;

registerTeamStatistic({
  id: "yellow_cards",
  label: "Yellow Cards",
  category: "other",
  description: "Tagged yellow cards shown to our players.",
  compute: (ctx) => countType(ownEvents(ctx.events), "yellow_card"),
});

registerTeamStatistic({
  id: "red_cards",
  label: "Red Cards",
  category: "other",
  description: "Tagged red cards and second yellows shown to our players.",
  compute: (ctx) => countType(ownEvents(ctx.events), "red_card", "second_yellow"),
});

registerTeamStatistic({
  id: "cards_against_opponent",
  label: "Opponent Cards",
  category: "other",
  description: "Cards tagged on the opponent side, i.e. shown against them.",
  compute: (ctx) => countType(opponentEvents(ctx.events), ...OWN_CARDS),
});
