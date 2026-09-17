// Phase 6C.2 — Workspace state (layers, filters, focus, selection, bookmarks,
// notes, presets). Bookmarks, notes and explicit presets persist per match.
// Temporary visibility/filter state starts clean whenever the workspace opens,
// so a filter left by this analyst (or another analyst on the same device) can
// never make a populated half look empty. Pure client state; no
// server calls, no schema changes. Consumed by the tagging workspace to derive
// a single `filteredEvents` array that both the pitch overlay and the timeline
// render — that's what keeps the two surfaces synchronized under every filter.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EVENT_DEFS,
  EVENT_CATEGORIES,
  type EventCategory,
  type MatchEventType,
  type MatchOutcome,
} from "@/lib/matches/event-schema";

export interface WorkspaceFilters {
  playerIds: string[];
  receiverIds: string[];
  teams: Array<"own" | "opponent" | "contested">;
  outcomes: MatchOutcome[];
  periods: string[];
  possessionIds: string[];
  minuteFrom: number | null;
  minuteTo: number | null;
  bookmarkedOnly: boolean;
  notedOnly: boolean;
  search: string;
}

export interface WorkspaceLayers {
  categories: Record<EventCategory, boolean>;
  types: Record<string, boolean>;
}

export type FocusMode =
  | { kind: "none" }
  | { kind: "player"; playerId: string }
  | { kind: "team"; team: "own" | "opponent" | "contested" }
  | { kind: "possession"; possessionId: string }
  | { kind: "period"; period: string };

export interface WorkspacePreset {
  id: string;
  name: string;
  filters: WorkspaceFilters;
  layers: WorkspaceLayers;
}

export interface WorkspaceState {
  layers: WorkspaceLayers;
  filters: WorkspaceFilters;
  focus: FocusMode;
  selection: string[]; // multi-selected event ids
  bookmarks: string[]; // starred event ids
  notes: Record<string, string>; // eventId → note text (client-only)
  presets: WorkspacePreset[];
  panelOpen: boolean;
}

export const EMPTY_FILTERS: WorkspaceFilters = {
  playerIds: [],
  receiverIds: [],
  teams: [],
  outcomes: [],
  periods: [],
  possessionIds: [],
  minuteFrom: null,
  minuteTo: null,
  bookmarkedOnly: false,
  notedOnly: false,
  search: "",
};

export function defaultLayers(): WorkspaceLayers {
  const categories = Object.fromEntries(EVENT_CATEGORIES.map((c) => [c.key, true])) as Record<
    EventCategory,
    boolean
  >;
  const types = Object.fromEntries(EVENT_DEFS.map((d) => [d.type, true])) as Record<
    string,
    boolean
  >;
  return { categories, types };
}

export const INITIAL_WORKSPACE: WorkspaceState = {
  layers: defaultLayers(),
  filters: EMPTY_FILTERS,
  focus: { kind: "none" },
  selection: [],
  bookmarks: [],
  notes: {},
  presets: [],
  panelOpen: false,
};

const KEY_PREFIX = "SHABANA_FC_WS_";
const keyFor = (m: string) => `${KEY_PREFIX}${m}`;

function readLocal(matchId: string): WorkspaceState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyFor(matchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    // Filters/layers/focus are working-session controls, not saved views.
    // Deliberate reusable views already have an explicit home in `presets`.
    // Reset transient controls on entry while preserving durable workspace
    // content such as bookmarks, notes and presets.
    return {
      ...INITIAL_WORKSPACE,
      ...parsed,
      layers: defaultLayers(),
      filters: EMPTY_FILTERS,
      focus: { kind: "none" },
      selection: [],
      panelOpen: false,
    };
  } catch {
    return null;
  }
}

function writeLocal(matchId: string, state: WorkspaceState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(matchId), JSON.stringify(state));
  } catch {
    /* noop */
  }
}

/** React hook — owns the workspace state and exposes memoized actions. */
export function useWorkspaceStore(matchId: string) {
  const [state, setState] = useState<WorkspaceState>(() => readLocal(matchId) ?? INITIAL_WORKSPACE);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Persist on every change. Cheap enough — state is small.
  useEffect(() => {
    writeLocal(matchId, state);
  }, [matchId, state]);

  const actions = useMemo(
    () => ({
      setPanelOpen: (open: boolean) => setState((s) => ({ ...s, panelOpen: open })),

      // Layers
      toggleCategory: (cat: EventCategory) =>
        setState((s) => ({
          ...s,
          layers: {
            ...s.layers,
            categories: { ...s.layers.categories, [cat]: !s.layers.categories[cat] },
          },
        })),
      toggleType: (t: MatchEventType) =>
        setState((s) => ({
          ...s,
          layers: { ...s.layers, types: { ...s.layers.types, [t]: !s.layers.types[t] } },
        })),
      setLayersAll: (v: boolean) =>
        setState((s) => ({
          ...s,
          layers: {
            categories: Object.fromEntries(
              Object.keys(s.layers.categories).map((k) => [k, v]),
            ) as Record<EventCategory, boolean>,
            types: Object.fromEntries(Object.keys(s.layers.types).map((k) => [k, v])) as Record<
              string,
              boolean
            >,
          },
        })),
      resetLayers: () => setState((s) => ({ ...s, layers: defaultLayers() })),

      // Filters
      patchFilters: (patch: Partial<WorkspaceFilters>) =>
        setState((s) => ({ ...s, filters: { ...s.filters, ...patch } })),
      resetFilters: () => setState((s) => ({ ...s, filters: EMPTY_FILTERS })),
      toggleFilterValue: <K extends keyof WorkspaceFilters>(k: K, v: string) =>
        setState((s) => {
          const arr = s.filters[k] as unknown as string[];
          const next = arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
          return { ...s, filters: { ...s.filters, [k]: next } as WorkspaceFilters };
        }),

      // Focus
      setFocus: (f: FocusMode) => setState((s) => ({ ...s, focus: f })),
      clearFocus: () => setState((s) => ({ ...s, focus: { kind: "none" } })),

      // Selection
      setSelection: (ids: string[]) => setState((s) => ({ ...s, selection: ids })),
      toggleSelected: (id: string) =>
        setState((s) => ({
          ...s,
          selection: s.selection.includes(id)
            ? s.selection.filter((x) => x !== id)
            : [...s.selection, id],
        })),
      clearSelection: () => setState((s) => ({ ...s, selection: [] })),

      // Bookmarks
      toggleBookmark: (id: string) =>
        setState((s) => ({
          ...s,
          bookmarks: s.bookmarks.includes(id)
            ? s.bookmarks.filter((x) => x !== id)
            : [...s.bookmarks, id],
        })),
      clearBookmarks: () => setState((s) => ({ ...s, bookmarks: [] })),

      // Notes
      setNote: (id: string, text: string) =>
        setState((s) => {
          const next = { ...s.notes };
          if (text.trim()) next[id] = text;
          else delete next[id];
          return { ...s, notes: next };
        }),

      // Presets
      savePreset: (name: string) =>
        setState((s) => ({
          ...s,
          presets: [
            ...s.presets,
            { id: crypto.randomUUID(), name, filters: s.filters, layers: s.layers },
          ],
        })),
      applyPreset: (id: string) =>
        setState((s) => {
          const p = s.presets.find((x) => x.id === id);
          return p ? { ...s, filters: p.filters, layers: p.layers } : s;
        }),
      deletePreset: (id: string) =>
        setState((s) => ({ ...s, presets: s.presets.filter((p) => p.id !== id) })),
    }),
    [],
  );

  const activeFilterCount = useMemo(
    () => countActive(state.filters, state.focus),
    [state.filters, state.focus],
  );
  const anyLayerOff = useMemo(
    () =>
      Object.values(state.layers.categories).some((v) => !v) ||
      Object.values(state.layers.types).some((v) => !v),
    [state.layers],
  );

  const setStateExternal = useCallback(
    (updater: (s: WorkspaceState) => WorkspaceState) => setState(updater),
    [],
  );

  return { state, actions, activeFilterCount, anyLayerOff, setState: setStateExternal };
}

function countActive(f: WorkspaceFilters, focus: FocusMode) {
  let n = 0;
  if (f.playerIds.length) n++;
  if (f.receiverIds.length) n++;
  if (f.teams.length) n++;
  if (f.outcomes.length) n++;
  if (f.periods.length) n++;
  if (f.possessionIds.length) n++;
  if (f.minuteFrom != null || f.minuteTo != null) n++;
  if (f.bookmarkedOnly) n++;
  if (f.notedOnly) n++;
  if (f.search.trim()) n++;
  if (focus.kind !== "none") n++;
  return n;
}

export type WorkspaceStoreApi = ReturnType<typeof useWorkspaceStore>;
