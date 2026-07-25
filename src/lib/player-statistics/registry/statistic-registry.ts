// Plugin registry for player-statistics calculators. Mirrors the analytics
// engine pattern: calculators self-register at import time; the engine is
// oblivious to specific ids.

import type { StatisticCalculator } from "../core/statistic-types";

const registry = new Map<string, StatisticCalculator>();

export function registerStatistic(calc: StatisticCalculator): void {
  if (registry.has(calc.id)) {
    throw new Error(`Statistic already registered: ${calc.id}`);
  }
  registry.set(calc.id, calc);
}

export function getStatistic(id: string): StatisticCalculator {
  const c = registry.get(id);
  if (!c) throw new Error(`Unknown statistic: ${id}`);
  return c;
}

export function hasStatistic(id: string): boolean {
  return registry.has(id);
}

export function listStatistics(): StatisticCalculator[] {
  return Array.from(registry.values());
}

export function listStatisticsByCategory(category: string): StatisticCalculator[] {
  return listStatistics().filter((c) => c.category === category);
}

/** Test-only. */
export function __clearRegistryForTests(): void {
  registry.clear();
}
