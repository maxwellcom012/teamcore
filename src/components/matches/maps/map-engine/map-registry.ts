// Plugin registry. No switch/case anywhere in the engine — maps opt in by
// calling `registerMap` at module scope. `MapProvider` imports the plugin
// barrel once so all built-in maps are registered before the UI renders.

import type { MapDefinition } from "./map-types";

const registry = new Map<string, MapDefinition>();
const listeners = new Set<() => void>();

export function registerMap(def: MapDefinition): void {
  // Idempotent — HMR re-runs module code and we don't want duplicates.
  registry.set(def.id, def);
  listeners.forEach((l) => l());
}

export function unregisterMap(id: string): void {
  if (registry.delete(id)) listeners.forEach((l) => l());
}

export function getMap(id: string): MapDefinition | undefined {
  return registry.get(id);
}

export function listMaps(): MapDefinition[] {
  return [...registry.values()];
}

export function subscribeMaps(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
