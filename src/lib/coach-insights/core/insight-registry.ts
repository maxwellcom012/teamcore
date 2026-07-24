// Plugin registry for coach-insight rules. Rule modules self-register at
// import time. The engine has zero knowledge of specific rules.

import type { InsightRuleDefinition } from "./insight-types";

const registry = new Map<string, InsightRuleDefinition>();

export function registerInsight(rule: InsightRuleDefinition): void {
  if (registry.has(rule.id)) {
    throw new Error(`Coach insight rule already registered: ${rule.id}`);
  }
  registry.set(rule.id, rule);
}

export function getInsight(id: string): InsightRuleDefinition {
  const r = registry.get(id);
  if (!r) throw new Error(`Unknown coach insight rule: ${id}`);
  return r;
}

export function hasInsight(id: string): boolean {
  return registry.has(id);
}

export function listInsights(): InsightRuleDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Test-only.
export function __clearInsightRegistryForTests(): void {
  registry.clear();
}
