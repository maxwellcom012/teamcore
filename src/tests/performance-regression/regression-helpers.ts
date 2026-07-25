// Shared helpers for Phase 12B regression tests. Wraps the Phase 12A
// benchmark infrastructure and exposes fixture-by-name resolution.

import type { MatchFixture } from "../fixtures/match-fixtures";
import {
  smallMatchFixture,
  mediumMatchFixture,
  largeMatchFixture,
} from "../fixtures/match-fixtures";
import type { Dataset } from "./performance-thresholds";

export const DATASETS: Dataset[] = ["small", "medium", "large"];

export function fixtureFor(dataset: Dataset): MatchFixture {
  switch (dataset) {
    case "small":
      return smallMatchFixture();
    case "medium":
      return mediumMatchFixture();
    case "large":
      return largeMatchFixture();
  }
}

// True when the current runtime exposes process.memoryUsage. When absent
// (browser, some edge runtimes) memory assertions become no-ops so tests
// remain portable.
export function memoryAvailable(): boolean {
  const proc = (
    globalThis as unknown as {
      process?: { memoryUsage?: () => unknown };
    }
  ).process;
  return !!(proc && typeof proc.memoryUsage === "function");
}
