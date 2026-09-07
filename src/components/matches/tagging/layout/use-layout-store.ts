// Layout state for the Tagging Workspace: local-first persistence with a
// debounced background sync to the per-user, per-match server row.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getWorkspaceLayout,
  resetWorkspaceLayout,
  saveWorkspaceLayout,
} from "@/lib/match-workspace-layout.functions";
import type { WorkspaceLayout } from "./layout-types";
import { defaultLayout, presetLayout, type LayoutPresetId } from "./widget-registry";
import {
  mergeWithRegistry,
  moveWidget,
  reorderWidget,
  resizeWidget,
  setWidgetHidden,
} from "./layout-engine";

const KEY_PREFIX = "SHABANA_FC_TAG_LAYOUT_";
const keyFor = (matchId: string) => `${KEY_PREFIX}${matchId}`;

interface StoredEnvelope {
  layout: WorkspaceLayout;
  savedAt: string;
}

function readLocal(matchId: string): StoredEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyFor(matchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredEnvelope>;
    if (!parsed?.layout) return null;
    return {
      layout: mergeWithRegistry(parsed.layout),
      savedAt: parsed.savedAt ?? new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

function writeLocal(matchId: string, envelope: StoredEnvelope) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(matchId), JSON.stringify(envelope));
  } catch {
    /* quota — layout is a preference, never block tagging */
  }
}

export function useLayoutStore(matchId: string) {
  const [layout, setLayout] = useState<WorkspaceLayout>(
    () => readLocal(matchId)?.layout ?? defaultLayout(),
  );
  const [editing, setEditing] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  // Pull the server copy once; the newer of (server, local) wins.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const remote = await getWorkspaceLayout({ data: { matchId } });
        if (cancelled || !remote) return;
        const local = readLocal(matchId);
        const remoteNewer =
          !local || new Date(remote.updated_at).getTime() > new Date(local.savedAt).getTime();
        if (remoteNewer) {
          const merged = mergeWithRegistry(remote.layout);
          setLayout(merged);
          writeLocal(matchId, { layout: merged, savedAt: remote.updated_at });
        }
      } catch {
        /* offline or unauthorized — keep the local layout */
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const persist = useCallback(
    (next: WorkspaceLayout) => {
      dirty.current = true;
      writeLocal(matchId, { layout: next, savedAt: new Date().toISOString() });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void saveWorkspaceLayout({ data: { matchId, layout: next } }).catch(() => {
          /* keep local copy; next change retries */
        });
      }, 800);
    },
    [matchId],
  );

  const apply = useCallback(
    (fn: (current: WorkspaceLayout) => WorkspaceLayout) => {
      setLayout((current) => {
        const next = fn(current);
        if (next === current) return current;
        persist(next);
        return next;
      });
    },
    [persist],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const actions = useMemo(
    () => ({
      setEditing,
      move: (id: string, pos: { x: number; y: number }) =>
        apply((current) => moveWidget(current, id, pos)),
      resize: (id: string, size: { w: number; h: number }) =>
        apply((current) => resizeWidget(current, id, size)),
      hide: (id: string) => apply((current) => setWidgetHidden(current, id, true)),
      show: (id: string) => apply((current) => setWidgetHidden(current, id, false)),
      toggleHidden: (id: string) =>
        apply((current) =>
          setWidgetHidden(current, id, !current.widgets.find((w) => w.id === id)?.hidden),
        ),
      reorder: (id: string, delta: -1 | 1) => apply((current) => reorderWidget(current, id, delta)),
      applyPreset: (preset: LayoutPresetId) => {
        apply(() => presetLayout(preset));
        toast.success("Layout preset applied");
      },
      reset: () => {
        const base = defaultLayout();
        setLayout(base);
        writeLocal(matchId, { layout: base, savedAt: new Date().toISOString() });
        if (timer.current) clearTimeout(timer.current);
        void resetWorkspaceLayout({ data: { matchId } }).catch(() => {
          /* local reset already applied */
        });
        toast.success("Layout reset to default");
      },
    }),
    [apply, matchId],
  );

  const hiddenWidgets = useMemo(
    () => layout.widgets.filter((w) => w.hidden).map((w) => w.id),
    [layout.widgets],
  );

  return { layout, editing, hydrated, hiddenWidgets, actions };
}

export type LayoutStoreApi = ReturnType<typeof useLayoutStore>;
