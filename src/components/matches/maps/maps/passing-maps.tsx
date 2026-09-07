import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";
// Derived passing visualizations. Every map here reuses the existing tagged
// pass family — only the presentation-level `filter` differs. No new event
// types, no analytics.

import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  StartPointsLayer,
  EndPointsLayer,
} from "../map-engine/layers";
import { isProgressive, isFinalThirdEntry } from "../map-engine/pitch-geometry";
import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";

const PASS_LAYERS = () => (
  <>
    <DirectionLayer />
    <ArrowsLayer />
    <StartPointsLayer />
    <BookmarksLayer />
    <SelectionLayer />
  </>
);

const OUTCOME_LEGEND = [
  {
    label: "Completed",
    color: OUTCOME_COLOR.successful,
    shape: "arrow" as const,
    match: (e: { event_type: string; outcome: string }) => isSuccessOutcome(e),
  },
  {
    label: "Incomplete",
    color: OUTCOME_COLOR.unsuccessful,
    shape: "arrow" as const,
    match: (e: { event_type: string; outcome: string }) => isFailureOutcome(e),
  },
];

registerMap({
  id: "key-passes-map",
  title: "Key Passes",
  description: "Passes that created a clear scoring opportunity.",
  category: "passing",
  eventTypes: ["pass_key", "chance_created", "assist"],
  legend: [
    { label: "Key pass", color: CATEGORY_COLOR.passing, shape: "arrow" },
    ...OUTCOME_LEGEND,
  ],
  render: PASS_LAYERS,
});

registerMap({
  id: "progressive-passes-map",
  title: "Progressive Passes",
  description: "Passes that advance the ball significantly upfield.",
  category: "passing",
  eventTypes: ["pass", "pass_key", "long_ball", "through_ball"],
  filter: isProgressive,
  legend: OUTCOME_LEGEND,
  render: PASS_LAYERS,
});

registerMap({
  id: "long-passes-map",
  title: "Long Passes",
  description: "Long balls and switches of play.",
  category: "passing",
  eventTypes: ["long_ball"],
  legend: OUTCOME_LEGEND,
  render: PASS_LAYERS,
});

registerMap({
  id: "crosses-map",
  title: "Crosses",
  description: "Deliveries into the box from wide areas.",
  category: "passing",
  eventTypes: ["cross"],
  legend: OUTCOME_LEGEND,
  render: () => (
    <>
      <DirectionLayer />
      <ArrowsLayer />
      <StartPointsLayer />
      <EndPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "through-balls-map",
  title: "Through Balls",
  description: "Passes played in behind the defensive line.",
  category: "passing",
  eventTypes: ["through_ball"],
  legend: OUTCOME_LEGEND,
  render: PASS_LAYERS,
});

registerMap({
  id: "final-third-entries-map",
  title: "Final Third Entries",
  description: "Passes entering the final third of the pitch.",
  category: "attacking",
  eventTypes: ["pass", "pass_key", "long_ball", "through_ball", "cross"],
  filter: isFinalThirdEntry,
  legend: OUTCOME_LEGEND,
  render: PASS_LAYERS,
});
