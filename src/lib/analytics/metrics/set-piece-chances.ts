import { registerMetric } from "../core/metric-registry";
import { possessionsEndingWithShot } from "./_chance-helpers";

const SET_PIECE_TYPES = new Set(["corner", "free_kick", "throw_in", "penalty", "set_piece"]);

// Set-piece chance = shot-ending possession containing at least one set-
// piece event. If the taxonomy exposes no set-piece events the result is 0.
registerMetric({
  id: "set_piece_chances",
  label: "Set Piece Chances",
  category: "attacking",
  tags: ["style", "chance_creation", "set_pieces"],
  description: "Shot-ending possessions containing at least one set-piece event.",
  compute: (ctx) => {
    const shots = possessionsEndingWithShot(ctx);
    const n = shots.filter((a) =>
      a.pairs.some((p) => !!p.event.event_type && SET_PIECE_TYPES.has(p.event.event_type)),
    ).length;
    return {
      metricId: "set_piece_chances",
      label: "Set Piece Chances",
      category: "attacking",
      total: n,
      meta: { heuristic: true },
    };
  },
});
