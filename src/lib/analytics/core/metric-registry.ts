// Plugin registry for analytics metrics. Metric modules self-register at
// import time; the engine has zero knowledge of specific metrics.

import type { MetricDefinition } from "./metric-types";

const registry = new Map<string, MetricDefinition>();

export function registerMetric(metric: MetricDefinition): void {
  if (registry.has(metric.id)) {
    throw new Error(`Metric already registered: ${metric.id}`);
  }
  registry.set(metric.id, metric);
}

export function getMetric(id: string): MetricDefinition {
  const m = registry.get(id);
  if (!m) throw new Error(`Unknown metric: ${id}`);
  return m;
}

export function hasMetric(id: string): boolean {
  return registry.has(id);
}

export function listMetrics(): MetricDefinition[] {
  return Array.from(registry.values());
}

export function listMetricsByCategory(category: string): MetricDefinition[] {
  return listMetrics().filter((m) => m.category === category);
}

// Test-only. Never called from production code.
export function __clearRegistryForTests(): void {
  registry.clear();
}
