// Shared helpers for team calculators. Every football definition here is
// imported from the canonical shared modules — nothing is re-defined locally,
// so Team, Player, Match and Visualization always agree.

import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";
import type { TeamStatisticEventRow } from "../core/statistic-types";

/** Our own actions only. Opponent-side rows describe situations against us. */
export const ownEvents = (events: readonly TeamStatisticEventRow[]) =>
  events.filter((e) => e.side === "own");

export const opponentEvents = (events: readonly TeamStatisticEventRow[]) =>
  events.filter((e) => e.side === "opponent");

export const ofType = (
  events: readonly TeamStatisticEventRow[],
  ...types: string[]
) => {
  const set = new Set(types);
  return events.filter((e) => set.has(e.event_type));
};

export const countType = (
  events: readonly TeamStatisticEventRow[],
  ...types: string[]
) => ofType(events, ...types).length;

export const countSuccessful = (
  events: readonly TeamStatisticEventRow[],
  ...types: string[]
) => ofType(events, ...types).filter(isSuccessOutcome).length;

/**
 * Rows whose recorded result carries a decided football meaning (win or loss)
 * through the canonical taxonomy. Reading the raw string missed configured
 * values such as `won` / `lost`, which silently shrank rate denominators.
 */
export const decidedOf = (
  events: readonly TeamStatisticEventRow[],
  ...types: string[]
) => ofType(events, ...types).filter((e) => isSuccessOutcome(e) || isFailureOutcome(e));

/** Percentage over a decided denominator; null when nothing is measurable. */
export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? (part * 100) / whole : null;
}
