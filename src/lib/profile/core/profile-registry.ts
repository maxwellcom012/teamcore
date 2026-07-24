// Plugin registry for tactical-profile rules. Profile modules self-register
// at import time. The engine has zero knowledge of specific profiles.

import type { ProfileDefinition } from "./profile-types";

const registry = new Map<string, ProfileDefinition>();

export function registerProfile(rule: ProfileDefinition): void {
  if (registry.has(rule.id)) {
    throw new Error(`Tactical profile already registered: ${rule.id}`);
  }
  registry.set(rule.id, rule);
}

export function getProfile(id: string): ProfileDefinition {
  const r = registry.get(id);
  if (!r) throw new Error(`Unknown tactical profile: ${id}`);
  return r;
}

export function hasProfile(id: string): boolean {
  return registry.has(id);
}

export function listProfiles(): ProfileDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Test-only.
export function __clearProfileRegistryForTests(): void {
  registry.clear();
}
