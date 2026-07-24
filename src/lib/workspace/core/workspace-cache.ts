// Analysis Workspace Engine — Phase 7B.1 (refined 7B.1.1)
//
// Per-workspace cache. Stores only engine outputs — never raw events.
// Invalidation ordering is driven by the pipeline manifest, not hardcoded
// here; the cache itself is a pure key/value store with dependency-aware
// bulk operations delegated to the caller through `getDownstream`.

import type {
  WorkspaceAnalytics,
  WorkspaceArtifacts,
  WorkspaceCacheKey,
  WorkspaceCoachInsights,
  WorkspaceIntelligence,
  WorkspaceProfiles,
  WorkspaceReport,
} from "./workspace-types";

export interface WorkspaceCacheEntries {
  analytics?: WorkspaceAnalytics;
  intelligence?: WorkspaceIntelligence;
  coachInsights?: WorkspaceCoachInsights;
  profiles?: WorkspaceProfiles;
  reportSections?: WorkspaceReport;
  artifacts?: WorkspaceArtifacts;
  // "documents" is an alias for "artifacts" — see resolveKey below.
  documents?: WorkspaceArtifacts;
}

export interface WorkspaceCache {
  get<K extends WorkspaceCacheKey>(key: K): WorkspaceCacheEntries[K];
  set<K extends WorkspaceCacheKey>(
    key: K,
    value: NonNullable<WorkspaceCacheEntries[K]>,
  ): void;
  has(key: WorkspaceCacheKey): boolean;
  invalidate(key: WorkspaceCacheKey): void;
  /** Invalidate `key` and every key downstream of it, per `downstream`. */
  invalidateFrom(
    key: WorkspaceCacheKey,
    downstream: (k: WorkspaceCacheKey) => WorkspaceCacheKey[],
  ): void;
  clear(): void;
  snapshot(): WorkspaceCacheEntries;
}

/** Normalize the "documents" alias to its canonical "artifacts" slot. */
function resolveKey(key: WorkspaceCacheKey): WorkspaceCacheKey {
  return key === "documents" ? "artifacts" : key;
}

export function createWorkspaceCache(): WorkspaceCache {
  const store: WorkspaceCacheEntries = {};

  return {
    get<K extends WorkspaceCacheKey>(key: K): WorkspaceCacheEntries[K] {
      const k = resolveKey(key) as K;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (store as any)[k];
    },
    set(key, value) {
      const k = resolveKey(key);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (store as any)[k] = value;
    },
    has(key) {
      const k = resolveKey(key);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (store as any)[k] !== undefined;
    },
    invalidate(key) {
      const k = resolveKey(key);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (store as any)[k];
    },
    invalidateFrom(key, downstream) {
      const seen = new Set<WorkspaceCacheKey>();
      const visit = (k: WorkspaceCacheKey) => {
        const c = resolveKey(k);
        if (seen.has(c)) return;
        seen.add(c);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        delete (store as any)[c];
        for (const next of downstream(c)) visit(next);
      };
      visit(key);
    },
    clear() {
      for (const k of Object.keys(store) as (keyof WorkspaceCacheEntries)[]) {
        delete store[k];
      }
    },
    snapshot() {
      return { ...store };
    },
  };
}
