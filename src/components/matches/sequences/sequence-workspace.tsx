// Sequence Workspace — read-only, in-memory consumption of the Sequence
// Engine. Reconstructs sequences from the match's persisted events on every
// render input change; nothing is written back to the database.

import { useMemo, useState } from "react";
import { ClipPlayerProvider } from "@/components/matches/maps/video/clip-player-provider";
import type { AttackDirectionMap } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import {
  filterSequences,
  reconstructSequences,
  summarizeSequences,
} from "@/lib/sequences";
import { resolveSequenceOrientation } from "./sequence-orientation";
import { SequenceSummaryStrip } from "./sequence-summary-strip";
import {
  EMPTY_FILTER_STATE,
  QUICK_PRESETS,
  SequenceFilters,
  activeQuickPreset,
  applyQuickPreset,
  toSequenceFilter,
  type SequenceFilterState,
} from "./sequence-filters";
import { SequenceList } from "./sequence-list";
import { SequenceDetail } from "./sequence-detail";
import { SequenceFeedCard } from "./sequence-feed-card";
import { SequenceInsightsPanel } from "./sequence-insights-panel";

export function SequenceWorkspace({
  matchId,
  events,
  roster,
  attackDirection,
  matchLabel,
}: {
  matchId: string;
  events: OverlayEvent[];
  roster: RosterPlayer[];
  attackDirection: AttackDirectionMap | null;
  matchLabel: string;
}) {
  const eventsById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);

  const orientation = useMemo(
    () => resolveSequenceOrientation(events, attackDirection),
    [events, attackDirection],
  );

  const sequences = useMemo(
    () =>
      // Persisted rows satisfy the engine's optional-field input contract.
      reconstructSequences({
        events: events as unknown as import("@/lib/sequences").SequenceInputEvent[],
        orientation: orientation.config,
      }).sequences,
    [events, orientation],
  );

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterState, setFilterState] = useState<SequenceFilterState>(EMPTY_FILTER_STATE);
  const filtered = useMemo(
    () => filterSequences(sequences, toSequenceFilter(filterState)),
    [sequences, filterState],
  );
  const summary = useMemo(() => summarizeSequences(filtered), [filtered]);

  const players = useMemo(() => {
    const ids = new Set<string>();
    for (const s of sequences) for (const id of s.players_involved) ids.add(id);
    return [...ids]
      .map((id) => ({ id, name: rosterMap.get(id)?.full_name ?? "Unknown player" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sequences, rosterMap]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => filtered.find((s) => s.sequence_id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  return (
    <ClipPlayerProvider matchId={matchId} roster={rosterMap}>
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto rounded-lg bg-background p-1 sm:p-2 lg:p-3">
        <SequenceSummaryStrip summary={summary} />
        {sequences.length > 0 && (
          <>
            <SequenceInsightsPanel
              sequences={filtered}
              activeChannel={filterState.channel ?? "all"}
              onChannel={(channel) => setFilterState((s) => ({ ...s, channel }))}
            />
            <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Quick filters">
              {QUICK_PRESETS.map((p) => {
                const active = activeQuickPreset(filterState) === p.value;
                return (
                  <button
                    key={p.value}
                    onClick={() => setFilterState((s) => applyQuickPreset(s, p.value))}
                    aria-pressed={active}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {sequences.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed p-8 text-center">
            <p className="max-w-md text-sm text-muted-foreground">
              No tagged events for this match yet. Sequences are built from your own team's tagged
              events — tag the match in the Tagging Workspace first.
            </p>
          </div>
        ) : (
          <div className="grid min-h-[70vh] flex-1 gap-4 lg:grid-cols-[minmax(220px,clamp(220px,20vw,300px))_minmax(0,1fr)] xl:gap-5">
            {/* Left sidebar — collapsed into a disclosure on narrow layouts so the
                pitch maps stay the first thing on screen, expanded from lg up. */}
            <aside className="min-h-0 overflow-y-auto rounded-lg border bg-card p-3 shadow-card sm:p-4">
              <button
                type="button"
                className="mb-2 w-full text-left text-[10px] font-semibold uppercase tracking-widest text-muted-foreground lg:hidden"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
              >
                {filtersOpen ? "Hide filters" : "Show filters"}
              </button>
              <div className={filtersOpen ? "block" : "hidden lg:block"}>
                <SequenceFilters state={filterState} onChange={setFilterState} players={players} />
              </div>
            </aside>

            {/* Right — sequence maps. */}
            <section className="min-h-0 overflow-y-auto pr-1" aria-label="Sequence results">
              {filtered.length === 0 ? (
                <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed p-8 text-sm text-muted-foreground">
                  No sequences match the current filters.
                </div>
              ) : filterState.type === "all" ? (
                <div
                  className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,32rem),1fr))] gap-3 pb-4 xl:gap-4"
                  data-testid="sequence-map-feed"
                >
                  {filtered.map((sequence) => (
                    <SequenceFeedCard
                      key={sequence.sequence_id}
                      sequence={sequence}
                      events={sequence.event_ids
                        .map((id) => eventsById.get(id))
                        .filter((event): event is OverlayEvent => event != null)}
                      roster={rosterMap}
                      mirrored={orientation.mirrored.get(sequence.period) ?? false}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(260px,320px)_1fr]">
                  <div className="min-h-[240px] xl:min-h-0">
                    <SequenceList
                      sequences={filtered}
                      selectedId={selected?.sequence_id ?? null}
                      onSelect={setSelectedId}
                    />
                  </div>
                  <div className="min-h-[400px] rounded-lg border p-3 xl:min-h-0">
                    {selected ? (
                      <SequenceDetail
                        matchId={matchId}
                        sequence={selected}
                        eventsById={eventsById}
                        roster={rosterMap}
                        matchLabel={matchLabel}
                        mirrored={orientation.mirrored.get(selected.period) ?? false}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                        Select a sequence to inspect it.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </ClipPlayerProvider>
  );
}
