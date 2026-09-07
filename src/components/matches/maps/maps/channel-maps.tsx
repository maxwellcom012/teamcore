// Channel analysis maps — the five-lane breakdowns (attacking, defensive and
// box entries) in the style of professional channel reports. Presentation
// only: they bucket the exact same tagged events the other maps draw, using
// the action origin as the tested/drawn point.
//
// Scope rules (own team only): the attacking maps use our actions; the
// defensive map uses our defensive actions plus opponent-tagged situations
// against us (shots/goals conceded) — never opponent team analysis.

import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  BookmarksLayer,
  ChannelsLayer,
  DirectionLayer,
  SelectionLayer,
  StartPointsLayer,
} from "../map-engine/layers";
import { CHANNELS, channelOfY } from "../map-engine/channels";
import { endsInBox, startsInBox } from "../map-engine/pitch-geometry";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import {
  ATTACKING_ACTION_TYPES,
  DEFENSIVE_ACTION_TYPES,
  PASS_EVENT_TYPES,
} from "@/lib/matches/action-taxonomy";

// Attacking family comes from the shared taxonomy — same list the heat maps use.
const ATTACK_TYPES = ATTACKING_ACTION_TYPES;

// Defensive family comes from the shared taxonomy (same list the defensive
// metrics use) — never redeclared here.
const DEFENSIVE_TYPES = DEFENSIVE_ACTION_TYPES;

/** Opponent-tagged events exist only as situations against us. */
const OPPONENT_SITUATION_TYPES = ["shot", "goal", "penalty", "own_goal"] as const;

const CARRY_TYPES = [...PASS_EVENT_TYPES, "dribble"] as const;

// Interactive legend: one chip per channel — clicking a chip hides exactly
// that lane's events (the workspace applies `match` as the hide predicate).
const channelLegend = CHANNELS.map((c) => ({
  label: c.label,
  color: c.color,
  shape: "dot" as const,
  match: (e: OverlayEvent) => e.y_start != null && channelOfY(e.y_start).key === c.key,
}));

registerMap({
  id: "attacking-channels-map",
  title: "Attacking Channel Analysis",
  description: "Where we attacked from — share of attacking actions per lane.",
  category: "attacking",
  frame: "full",
  eventTypes: ATTACK_TYPES,
  filter: (e) => e.side !== "opponent",
  legend: channelLegend,
  render: () => (
    <>
      <ChannelsLayer noun="attacks" />
      <DirectionLayer />
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "defensive-channels-map",
  title: "Defensive Channel Analysis",
  description: "Where we were attacked — our defensive actions and opponent situations per lane.",
  category: "defensive",
  frame: "full",
  eventTypes: [...DEFENSIVE_TYPES, ...OPPONENT_SITUATION_TYPES],
  filter: (e) =>
    e.side === "opponent"
      ? (OPPONENT_SITUATION_TYPES as readonly string[]).includes(e.event_type)
      : (DEFENSIVE_TYPES as readonly string[]).includes(e.event_type),
  legend: channelLegend,
  render: () => (
    <>
      <ChannelsLayer toward="defend" noun="attacks against" showTypes />
      <DirectionLayer />
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "box-entry-channels-map",
  title: "Box Entry Channels",
  description: "From where we entered the opposition box — entries grouped by origin lane.",
  category: "attacking",
  frame: "full",
  eventTypes: CARRY_TYPES,
  filter: (e) => e.side !== "opponent" && endsInBox(e) && !startsInBox(e),
  legend: channelLegend,
  render: () => (
    <>
      <ChannelsLayer labelX={104} noun="entries" />
      <DirectionLayer />
      <ArrowsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
