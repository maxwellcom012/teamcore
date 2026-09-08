// Phase 7.9 — one reusable way to turn persisted match rows into sequences.
//
// Team Profile, Match Analysis, Sequence Workspace, Player Profile and Reports
// all need "reconstruct every match at read time, with the correct attack
// direction". That work lives here once. Historical matches are processed on
// read: nothing is migrated, re-tagged or written back.

import { reconstructSequences, type MatchSequence } from "@/lib/sequences";
import type { SequenceMatchContext, MatchVenue } from "./sequence-aggregate";
import {
  resolveSequenceOrientation,
  type ResolvedSequenceOrientation,
} from "@/components/matches/sequences/sequence-orientation";
import type { AttackDirectionMap } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export interface SequenceDatasetMatch {
  id: string;
  opponent_name?: string | null;
  competition_name?: string | null;
  venue_type?: string | null;
  kickoff_at?: string | null;
  status?: string | null;
  attack_direction?: Record<string, "left" | "right"> | null;
}

export interface SequenceDatasetInput {
  matches: readonly SequenceDatasetMatch[];
  /** Persisted event rows for those matches, in any order. */
  events: readonly { match_id?: string | null }[];
}

export interface BuiltSequenceDataset {
  sequences: MatchSequence[];
  contexts: SequenceMatchContext[];
  orientationByMatch: Map<string, ResolvedSequenceOrientation>;
  /** Matches with no tagged events — reported, never silently dropped. */
  matchesWithoutEvents: string[];
}

const VENUES = new Set<MatchVenue>(["home", "away", "neutral"]);

function venueOf(raw: string | null | undefined): MatchVenue {
  const v = (raw ?? "").toLowerCase() as MatchVenue;
  return VENUES.has(v) ? v : "unknown";
}

export function matchContextOf(m: SequenceDatasetMatch): SequenceMatchContext {
  return {
    matchId: m.id,
    label: m.opponent_name ? `vs ${m.opponent_name}` : "Match",
    competition: m.competition_name ?? null,
    venue: venueOf(m.venue_type),
    kickoffAt: m.kickoff_at ?? null,
  };
}

export function buildSequenceDataset(input: SequenceDatasetInput): BuiltSequenceDataset {
  const byMatch = new Map<string, OverlayEvent[]>();
  for (const raw of input.events) {
    const id = raw.match_id;
    if (!id) continue;
    const e = raw as unknown as OverlayEvent;
    const list = byMatch.get(id);
    if (list) list.push(e);
    else byMatch.set(id, [e]);
  }

  const sequences: MatchSequence[] = [];
  const contexts: SequenceMatchContext[] = [];
  const orientationByMatch = new Map<string, ResolvedSequenceOrientation>();
  const matchesWithoutEvents: string[] = [];

  for (const m of input.matches) {
    contexts.push(matchContextOf(m));
    const events = byMatch.get(m.id) ?? [];
    if (events.length === 0) {
      matchesWithoutEvents.push(m.id);
      continue;
    }
    const orientation = resolveSequenceOrientation(
      events,
      (m.attack_direction ?? null) as AttackDirectionMap | null,
    );
    orientationByMatch.set(m.id, orientation);
    sequences.push(
      ...reconstructSequences({
        events: events as unknown as Parameters<typeof reconstructSequences>[0]["events"],
        orientation: orientation.config,
      }).sequences,
    );
  }

  return { sequences, contexts, orientationByMatch, matchesWithoutEvents };
}
