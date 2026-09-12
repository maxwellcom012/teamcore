// Shared filter state for the Team Analysis section.
//
// A tiny module-level store (no provider) so the selection survives moving
// between Team tabs and full reloads. Presentation only: it holds the filter
// payload, never any derived statistic.

import { useCallback, useSyncExternalStore } from "react";

import type { TeamStatisticFilters } from "@/lib/team-statistics";

export interface TeamFilterState {
  filters: TeamStatisticFilters;
  /** "all" when no single player is selected. */
  playerId: string;
}

const STORAGE_KEY = "teamcore.team-filters.v1";
const EMPTY: TeamFilterState = { filters: {}, playerId: "all" };

let state: TeamFilterState = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<TeamFilterState> | null;
    if (!parsed || typeof parsed !== "object") return;
    state = {
      filters:
        parsed.filters && typeof parsed.filters === "object"
          ? (parsed.filters as TeamStatisticFilters)
          : {},
      playerId: typeof parsed.playerId === "string" ? parsed.playerId : "all",
    };
  } catch {
    // Corrupt or unavailable storage: fall back to no filters.
  }
}

function persist(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore private-mode / quota failures.
  }
}

function emit(next: TeamFilterState): void {
  state = next;
  persist();
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  hydrate();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): TeamFilterState {
  hydrate();
  return state;
}

function getServerSnapshot(): TeamFilterState {
  return EMPTY;
}

export function resetTeamFilters(): void {
  emit(EMPTY);
}

export function useTeamFilters() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setFilters = useCallback((next: TeamStatisticFilters) => {
    emit({ ...state, filters: next });
  }, []);

  const setPlayerId = useCallback((next: string) => {
    emit({ ...state, playerId: next || "all" });
  }, []);

  const reset = useCallback(() => resetTeamFilters(), []);

  return {
    filters: snapshot.filters,
    playerId: snapshot.playerId,
    setFilters,
    setPlayerId,
    reset,
  };
}
