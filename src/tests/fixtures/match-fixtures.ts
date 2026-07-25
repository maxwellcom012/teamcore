// Reusable event fixtures. Deterministic. No I/O, no engine execution.

import type { RawMatchEventRow } from "@/lib/football-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import { buildRawEvent, generateRawEvents } from "../builders/raw-event-builder";

export const DEFAULT_ORIENTATION: PeriodOrientationConfig = {
  firstHalf: "btt",
  secondHalf: "ttb",
};

export interface MatchFixture {
  name: string;
  events: RawMatchEventRow[];
  orientation: PeriodOrientationConfig;
}

export function emptyMatchFixture(): MatchFixture {
  return { name: "empty", events: [], orientation: DEFAULT_ORIENTATION };
}

export function smallMatchFixture(): MatchFixture {
  const events: RawMatchEventRow[] = [
    buildRawEvent({
      id: "e1",
      event_type: "pass",
      outcome: "successful",
      x_start: 20,
      y_start: 50,
      x_end: 40,
      y_end: 50,
    }),
    buildRawEvent({
      id: "e2",
      event_type: "pass",
      outcome: "successful",
      x_start: 40,
      y_start: 50,
      x_end: 60,
      y_end: 60,
    }),
    buildRawEvent({
      id: "e3",
      event_type: "shot",
      outcome: "off_target",
      x_start: 80,
      y_start: 50,
      x_end: 100,
      y_end: 50,
    }),
  ];
  return { name: "small", events, orientation: DEFAULT_ORIENTATION };
}

export function mediumMatchFixture(): MatchFixture {
  const events = [
    ...generateRawEvents({
      count: 40,
      period: "first_half",
      eventType: "pass",
      outcome: "successful",
    }),
    ...generateRawEvents({
      count: 40,
      period: "second_half",
      eventType: "pass",
      outcome: "successful",
    }),
    ...generateRawEvents({
      count: 10,
      period: "second_half",
      eventType: "shot",
      outcome: "on_target",
    }),
  ];
  return { name: "medium", events, orientation: DEFAULT_ORIENTATION };
}

export function largeMatchFixture(): MatchFixture {
  const events = [
    ...generateRawEvents({
      count: 300,
      period: "first_half",
      eventType: "pass",
      outcome: "successful",
    }),
    ...generateRawEvents({
      count: 300,
      period: "second_half",
      eventType: "pass",
      outcome: "successful",
    }),
    ...generateRawEvents({
      count: 40,
      period: "second_half",
      eventType: "shot",
      outcome: "on_target",
    }),
    ...generateRawEvents({ count: 60, period: "first_half", eventType: "duel", outcome: "won" }),
  ];
  return { name: "large", events, orientation: DEFAULT_ORIENTATION };
}
