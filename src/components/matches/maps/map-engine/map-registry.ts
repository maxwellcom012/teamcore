// Plugin registry. No switch/case anywhere in the engine — maps opt in by
// calling `registerMap` at module scope. `MapProvider` imports the plugin
// barrel once so all built-in maps are registered before the UI renders.

import type { MapDefinition } from "./map-types";

const registry = new Map<string, MapDefinition>();
const listeners = new Set<() => void>();

// Cached snapshot for `useSyncExternalStore`. React requires that the
// snapshot returned by `getSnapshot` is referentially stable between
// notifications — returning a fresh array every call throws
// "The result of getSnapshot should be cached to avoid an infinite loop"
// and produces "Maximum update depth exceeded" in every consumer. We
// therefore rebuild the array only when the registry mutates.
let snapshot: readonly MapDefinition[] = Object.freeze<MapDefinition[]>([]);

function refreshSnapshot(): void {
  snapshot = Object.freeze([...registry.values()]);
}

function notify(): void {
  listeners.forEach((l) => l());
}

export function registerMap(def: MapDefinition): void {
  const prev = registry.get(def.id);
  // Idempotent — HMR re-runs module code and we don't want duplicates.
  // If the exact same definition is re-registered (same reference), skip
  // notifying to avoid unnecessary snapshot churn.
  if (prev === def) return;
  registry.set(def.id, def);
  refreshSnapshot();
  notify();
}

export function unregisterMap(id: string): void {
  if (registry.delete(id)) {
    refreshSnapshot();
    notify();
  }
}

export function getMap(id: string): MapDefinition | undefined {
  return registry.get(id);
}

export function listMaps(): readonly MapDefinition[] {
  return snapshot;
}

export function subscribeMaps(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
