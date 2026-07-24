// Plugin registry for intelligence rules. Rule modules self-register at
// import time. The engine has zero knowledge of specific rules.

import type { IntelligenceRuleDefinition } from "./intelligence-types";

const registry = new Map<string, IntelligenceRuleDefinition>();

export function registerIntelligence(rule: IntelligenceRuleDefinition): void {
  if (registry.has(rule.id)) {
    throw new Error(`Intelligence rule already registered: ${rule.id}`);
  }
  registry.set(rule.id, rule);
}

export function getIntelligence(id: string): IntelligenceRuleDefinition {
  const r = registry.get(id);
  if (!r) throw new Error(`Unknown intelligence rule: ${id}`);
  return r;
}

export function hasIntelligence(id: string): boolean {
  return registry.has(id);
}

export function listIntelligence(): IntelligenceRuleDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Test-only. Never called from production code.
export function __clearIntelligenceRegistryForTests(): void {
  registry.clear();
}
