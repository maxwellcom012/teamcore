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
  SequenceFilters,
  toSequenceFilter,
  type SequenceFilterState,
} from "./sequence-filters";
import { SequenceList } from "./sequence-list";
import { SequenceDetail } from "./sequence-detail";
import { SequenceFeedCard } from "./sequence-feed-card";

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
      <div className="flex h-full min-h-0 flex-col gap-3 p-4">
        <SequenceSummaryStrip summary={summary} />
        <SequenceFilters state={filterState} onChange={setFilterState} players={players} />

        {sequences.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed p-8 text-center">
            <p className="max-w-md text-sm text-muted-foreground">
              No tagged events for this match yet. Sequences are built from your own team's tagged
              events — tag the match in the Tagging Workspace first.
            </p>
          </div>
        ) : filterState.type === "all" ? (
          <div className="min-h-0 flex-1 overflow-y-auto pr-1" data-testid="sequence-map-feed">
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-4">
              {filtered.length > 0 ? (
                filtered.map((sequence) => (
                  <SequenceFeedCard
                    key={sequence.sequence_id}
                    sequence={sequence}
                    events={sequence.event_ids
                      .map((id) => eventsById.get(id))
                      .filter((event): event is OverlayEvent => event != null)}
                    roster={rosterMap}
                    mirrored={orientation.mirrored.get(sequence.period) ?? false}
                  />
                ))
              ) : (
                <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed p-8 text-sm text-muted-foreground">
                  No sequences match the current filters.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(280px,360px)_1fr]">
            <div className="min-h-[240px] lg:min-h-0">
              <SequenceList
                sequences={filtered}
                selectedId={selected?.sequence_id ?? null}
                onSelect={setSelectedId}
              />
            </div>
            <div className="min-h-[400px] rounded-lg border p-3 lg:min-h-0">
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
      </div>
    </ClipPlayerProvider>
  );
}
