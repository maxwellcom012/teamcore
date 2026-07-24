// Analysis Workspace Engine — Phase 7B.1
//
// Per-workspace cache. Stores only engine outputs — never raw events.
// Each slot may be invalidated / refreshed independently.

import type {
  WorkspaceAnalytics,
  WorkspaceCacheKey,
  WorkspaceCoachInsights,
  WorkspaceDocuments,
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
  documents?: WorkspaceDocuments;
}

export interface WorkspaceCache {
  get<K extends WorkspaceCacheKey>(key: K): WorkspaceCacheEntries[K];
  set<K extends WorkspaceCacheKey>(
    key: K,
    value: NonNullable<WorkspaceCacheEntries[K]>,
  ): void;
  has(key: WorkspaceCacheKey): boolean;
  invalidate(key: WorkspaceCacheKey): void;
  invalidateFrom(key: WorkspaceCacheKey): void; // key + all downstream
  clear(): void;
  snapshot(): WorkspaceCacheEntries;
}

// Downstream ordering — invalidating a slot must also drop everything
// derived from it, since later layers hold references to earlier outputs.
const ORDER: WorkspaceCacheKey[] = [
  "analytics",
  "intelligence",
  "coachInsights",
  "profiles",
  "reportSections",
  "documents",
];

export function createWorkspaceCache(): WorkspaceCache {
  const store: WorkspaceCacheEntries = {};

  return {
    get<K extends WorkspaceCacheKey>(key: K): WorkspaceCacheEntries[K] {
      return store[key];
    },
    set(key, value) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (store as any)[key] = value;
    },
    has(key) {
      return store[key] !== undefined;
    },
    invalidate(key) {
      delete store[key];
    },
    invalidateFrom(key) {
      const idx = ORDER.indexOf(key);
      if (idx < 0) return;
      for (let i = idx; i < ORDER.length; i++) {
        delete store[ORDER[i]!];
      }
    },
    clear() {
      for (const k of ORDER) delete store[k];
    },
    snapshot() {
      return { ...store };
    },
  };
}
