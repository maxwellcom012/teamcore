// Plugin registry for team-statistics calculators. Mirrors the analytics
// engine and player-statistics registry patterns: calculators self-register
// at import time; the engine is oblivious to specific ids.

import type { TeamStatisticCalculator } from "../core/statistic-types";

const registry = new Map<string, TeamStatisticCalculator>();

export function registerTeamStatistic(calc: TeamStatisticCalculator): void {
  // Hot reload re-runs calculator modules; replace instead of failing the page.
  if (registry.has(calc.id) && !import.meta.hot) {
    throw new Error(`Team statistic already registered: ${calc.id}`);
  }
  registry.set(calc.id, calc);
}

export function getTeamStatistic(id: string): TeamStatisticCalculator {
  const c = registry.get(id);
  if (!c) throw new Error(`Unknown team statistic: ${id}`);
  return c;
}

export function hasTeamStatistic(id: string): boolean {
  return registry.has(id);
}

export function listTeamStatistics(): TeamStatisticCalculator[] {
  return Array.from(registry.values());
}

export function listTeamStatisticsByCategory(
  category: string,
): TeamStatisticCalculator[] {
  return listTeamStatistics().filter((c) => c.category === category);
}

/** Test-only. */
export function __clearRegistryForTests(): void {
  registry.clear();
}
