// Layout state for the Tagging Workspace: local-first persistence with a
// debounced background sync to the per-user, per-match server row.
// Holds both arrangements — the 12-column grid and the floating overlay — plus
// the active mode. Older stored rows (grid only) load unchanged.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getWorkspaceLayout,
  resetWorkspaceLayout,
  saveWorkspaceLayout,
} from "@/lib/match-workspace-layout.functions";
import type { WorkspaceLayout } from "./layout-types";
import type { DockSide, FloatLayout } from "./float-types";
import { defaultLayout, presetLayout, type LayoutPresetId } from "./widget-registry";
import { defaultFloatLayout, floatPresetLayout, type FloatPresetId } from "./float-registry";
import {
  mergeWithRegistry,
  moveWidget,
  reorderWidget,
  resizeWidget,
  setWidgetHidden,
} from "./layout-engine";
import {
  bringToFront,
  mergeFloatWithRegistry,
  moveWindow,
  resizeWindow,
  setDock,
  setWindowCollapsed,
  setWindowHidden,
  setWindowOpacity,
  type Surface,
} from "./float-engine";

const KEY_PREFIX = "SHABANA_FC_TAG_LAYOUT_";
const keyFor = (matchId: string) => `${KEY_PREFIX}${matchId}`;

export type WorkspaceMode = "grid" | "float";

interface StoredEnvelope {
  layout: WorkspaceLayout;
  float: FloatLayout;
  mode: WorkspaceMode;
  savedAt: string;
}

function readMode(value: unknown): WorkspaceMode {
  return value === "float" ? "float" : "grid";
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
      float: mergeFloatWithRegistry(parsed.float),
      mode: readMode(parsed.mode),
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
  const initial = useRef<StoredEnvelope | null>(readLocal(matchId));
  const [layout, setLayout] = useState<WorkspaceLayout>(
    () => initial.current?.layout ?? defaultLayout(),
  );
  const [float, setFloat] = useState<FloatLayout>(
    () => initial.current?.float ?? defaultFloatLayout(),
  );
  const [mode, setMode] = useState<WorkspaceMode>(() => initial.current?.mode ?? "grid");
  const [editing, setEditing] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef<{ layout: WorkspaceLayout; float: FloatLayout; mode: WorkspaceMode }>({
    layout,
    float,
    mode,
  });
  current.current = { layout, float, mode };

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
          const raw = remote.layout as unknown as Record<string, unknown>;
          const mergedGrid = mergeWithRegistry(remote.layout);
          const mergedFloat = mergeFloatWithRegistry(raw["float"]);
          const remoteMode = readMode(raw["mode"]);
          setLayout(mergedGrid);
          setFloat(mergedFloat);
          setMode(remoteMode);
          writeLocal(matchId, {
            layout: mergedGrid,
            float: mergedFloat,
            mode: remoteMode,
            savedAt: remote.updated_at,
          });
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
    (next: { layout: WorkspaceLayout; float: FloatLayout; mode: WorkspaceMode }) => {
      writeLocal(matchId, { ...next, savedAt: new Date().toISOString() });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void saveWorkspaceLayout({
          data: {
            matchId,
            layout: { ...next.layout, mode: next.mode, float: next.float },
          },
        }).catch(() => {
          /* keep local copy; next change retries */
        });
      }, 800);
    },
    [matchId],
  );

  const applyGrid = useCallback(
    (fn: (current: WorkspaceLayout) => WorkspaceLayout) => {
      setLayout((cur) => {
        const next = fn(cur);
        if (next === cur) return cur;
        persist({ layout: next, float: current.current.float, mode: current.current.mode });
        return next;
      });
    },
    [persist],
  );

  const applyFloat = useCallback(
    (fn: (current: FloatLayout) => FloatLayout) => {
      setFloat((cur) => {
        const next = fn(cur);
        if (next === cur) return cur;
        persist({ layout: current.current.layout, float: next, mode: current.current.mode });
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
      setMode: (next: WorkspaceMode) => {
        setMode(next);
        persist({ layout: current.current.layout, float: current.current.float, mode: next });
      },
      move: (id: string, pos: { x: number; y: number }) =>
        applyGrid((cur) => moveWidget(cur, id, pos)),
      resize: (id: string, size: { w: number; h: number }) =>
        applyGrid((cur) => resizeWidget(cur, id, size)),
      hide: (id: string) => applyGrid((cur) => setWidgetHidden(cur, id, true)),
      show: (id: string) => applyGrid((cur) => setWidgetHidden(cur, id, false)),
      toggleHidden: (id: string) =>
        applyGrid((cur) =>
          setWidgetHidden(cur, id, !cur.widgets.find((w) => w.id === id)?.hidden),
        ),
      reorder: (id: string, delta: -1 | 1) => applyGrid((cur) => reorderWidget(cur, id, delta)),
      applyPreset: (preset: LayoutPresetId) => {
        applyGrid(() => presetLayout(preset));
        toast.success("Layout preset applied");
      },

      // Overlay mode
      moveWindow: (id: string, pos: { x: number; y: number }, surface: Surface) =>
        applyFloat((cur) => moveWindow(cur, id, pos, surface)),
      resizeWindow: (id: string, size: { w: number; h: number }, surface: Surface) =>
        applyFloat((cur) => resizeWindow(cur, id, size, surface)),
      setWindowOpacity: (id: string, opacity: number) =>
        applyFloat((cur) => setWindowOpacity(cur, id, opacity)),
      setWindowCollapsed: (id: string, collapsed: boolean) =>
        applyFloat((cur) => setWindowCollapsed(cur, id, collapsed)),
      setWindowHidden: (id: string, hidden: boolean) =>
        applyFloat((cur) => setWindowHidden(cur, id, hidden)),
      toggleWindowHidden: (id: string) =>
        applyFloat((cur) =>
          setWindowHidden(cur, id, !cur.windows.find((w) => w.id === id)?.hidden),
        ),
      bringToFront: (id: string) => applyFloat((cur) => bringToFront(cur, id)),
      setDock: (side: DockSide) => applyFloat((cur) => setDock(cur, side)),
      applyFloatPreset: (preset: FloatPresetId) => {
        applyFloat(() => floatPresetLayout(preset));
        toast.success("Overlay preset applied");
      },

      reset: () => {
        const base = defaultLayout();
        const baseFloat = defaultFloatLayout();
        setLayout(base);
        setFloat(baseFloat);
        writeLocal(matchId, {
          layout: base,
          float: baseFloat,
          mode: current.current.mode,
          savedAt: new Date().toISOString(),
        });
        if (timer.current) clearTimeout(timer.current);
        void resetWorkspaceLayout({ data: { matchId } }).catch(() => {
          /* local reset already applied */
        });
        toast.success("Layout reset to default");
      },
    }),
    [applyGrid, applyFloat, persist, matchId],
  );

  const hiddenWidgets = useMemo(
    () => layout.widgets.filter((w) => w.hidden).map((w) => w.id),
    [layout.widgets],
  );

  const hiddenWindows = useMemo(
    () => float.windows.filter((w) => w.hidden).map((w) => w.id),
    [float.windows],
  );

  return { layout, float, mode, editing, hydrated, hiddenWidgets, hiddenWindows, actions };
}

export type LayoutStoreApi = ReturnType<typeof useLayoutStore>;
