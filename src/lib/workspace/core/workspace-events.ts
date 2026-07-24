// Analysis Workspace Engine — Phase 7B.1
//
// Lightweight synchronous event emitter. Pure TS. No React. No UI.
// Listeners are invoked in registration order; a throwing listener does
// not affect the others.

import type {
  WorkspaceCacheKey,
  WorkspaceEvent,
  WorkspaceEventName,
} from "./workspace-types";

export type WorkspaceEventListener = (event: WorkspaceEvent) => void;

export interface WorkspaceEmitter {
  on(type: WorkspaceEventName, listener: WorkspaceEventListener): () => void;
  off(type: WorkspaceEventName, listener: WorkspaceEventListener): void;
  emit(event: WorkspaceEvent): void;
  clear(): void;
}

export function createWorkspaceEmitter(): WorkspaceEmitter {
  const listeners = new Map<WorkspaceEventName, Set<WorkspaceEventListener>>();

  return {
    on(type, listener) {
      let bucket = listeners.get(type);
      if (!bucket) {
        bucket = new Set();
        listeners.set(type, bucket);
      }
      bucket.add(listener);
      return () => bucket!.delete(listener);
    },
    off(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(event) {
      const bucket = listeners.get(event.type);
      if (!bucket) return;
      for (const listener of bucket) {
        try {
          listener(event);
        } catch {
          // listener failures must never propagate into the engine
        }
      }
    },
    clear() {
      listeners.clear();
    },
  };
}

export function makeEvent(
  type: WorkspaceEventName,
  workspaceId: string,
  extra?: { key?: WorkspaceCacheKey; error?: string },
): WorkspaceEvent {
  return {
    type,
    workspaceId,
    at: new Date().toISOString(),
    key: extra?.key,
    error: extra?.error,
  };
}
