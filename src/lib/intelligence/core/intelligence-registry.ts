// Plugin registry for intelligence rules. Rule modules self-register at
// import time; the engine never references specific rules by name.

import type {
  IntelligenceRuleDefinition,
} from "./intelligence-types";
import type { IntelligenceCategory } from "./intelligence-result";

const registry = new Map<string, IntelligenceRuleDefinition>();

export function registerIntelligenceRule(rule: IntelligenceRuleDefinition): void {
  if (registry.has(rule.id)) {
    throw new Error(`Intelligence rule already registered: ${rule.id}`);
  }
  registry.set(rule.id, rule);
}

export function getIntelligenceRule(id: string): IntelligenceRuleDefinition {
  const r = registry.get(id);
  if (!r) throw new Error(`Unknown intelligence rule: ${id}`);
  return r;
}

export function hasIntelligenceRule(id: string): boolean {
  return registry.has(id);
}

export function listIntelligenceRules(): IntelligenceRuleDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

export function listIntelligenceRulesByCategory(
  category: IntelligenceCategory,
): IntelligenceRuleDefinition[] {
  return listIntelligenceRules().filter((r) => r.category === category);
}

// Test-only.
export function __clearIntelligenceRegistryForTests(): void {
  registry.clear();
}
