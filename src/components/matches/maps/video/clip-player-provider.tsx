// Phase 4 — one clip player for the whole Visualization Center.
//
// Any map (or list) that selects a match event gets video playback for free:
// the map calls onSelect(eventId) as it always has, the workspace hands the
// event to `openClip`, and this provider resolves the source and shows the
// overlay. No map-specific playback logic, no second visualization engine.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { listVideoSources } from "@/lib/match-video.functions";
import { getSessionVideoUrl } from "@/components/matches/tagging/video/video-session-urls";
import {
  DEFAULT_CLIP_ROLL,
  hasVideoTiming,
  resolveClip,
  type ClipRoll,
  type ClipStatus,
  type ResolvedClip,
} from "@/lib/matches/video-clip";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { ClipPlayerOverlay } from "./clip-player-overlay";

interface ClipPlayerCtx {
  /** Open the overlay for this event (always opens; explains when unplayable). */
  openClip: (event: OverlayEvent, rollOverride?: ClipRoll) => void;
  /** Resolve an event to its clip without opening the overlay (playlist mode).
   *  Same single synchronization system — no second timing mechanism. */
  resolveEventClip: (event: OverlayEvent) => ResolvedClip;
  /** Cheap check used to render "Play clip" affordances. */
  clipStatus: (event: OverlayEvent) => ClipStatus;
  hasAnySource: boolean;
  roll: ClipRoll;
  setRoll: (roll: ClipRoll) => void;
  /** Whether clicking an event on a map opens its clip automatically. */
  autoOpen: boolean;
  setAutoOpen: (v: boolean) => void;
}

const Ctx = createContext<ClipPlayerCtx | null>(null);

export function useClipPlayer(): ClipPlayerCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useClipPlayer must be used inside <ClipPlayerProvider>");
  return ctx;
}

/** Same context, but safe outside the Visualization Center (returns null). */
export function useClipPlayerOptional(): ClipPlayerCtx | null {
  return useContext(Ctx);
}

export function ClipPlayerProvider({
  matchId,
  roster,
  children,
  onUpdateEventTime,
}: {
  matchId: string;
  roster: Map<string, RosterPlayer>;
  children: ReactNode;
  /** When supplied, the overlay can correct a mis-timed event (tagging only). */
  onUpdateEventTime?: (eventId: string, patch: Record<string, unknown>) => void;
}) {
  // Videos are never preloaded: only the source rows are fetched (tiny), and a
  // media element is created when the analyst actually asks for a clip.
  const sourcesQ = useQuery({
    queryKey: ["match-video-sources", matchId] as const,
    queryFn: () => listVideoSources({ data: { matchId } }),
  });
  const sources = (sourcesQ.data ?? []) as unknown as VideoSourceRow[];

  const [roll, setRoll] = useState<ClipRoll>(DEFAULT_CLIP_ROLL);
  const [autoOpen, setAutoOpen] = useState(true);
  const [clip, setClip] = useState<ResolvedClip | null>(null);

  const sessionUrl = useCallback(
    (source: VideoSourceRow) => getSessionVideoUrl(source.match_id, source.period),
    [],
  );

  const resolve = useCallback(
    (event: OverlayEvent) => resolveClip({ event, sources, sessionUrl, roll }),
    [sources, sessionUrl, roll],
  );

  const openClip = useCallback(
    (event: OverlayEvent, rollOverride?: ClipRoll) =>
      setClip(
        rollOverride
          ? resolveClip({ event, sources, sessionUrl, roll: rollOverride })
          : resolve(event),
      ),
    [resolve, sources, sessionUrl],
  );
  const clipStatus = useCallback(
    (event: OverlayEvent) => (hasVideoTiming(event) ? resolve(event).status : "no-timing"),
    [resolve],
  );

  const value = useMemo<ClipPlayerCtx>(
    () => ({
      openClip,
      resolveEventClip: resolve,
      clipStatus,
      hasAnySource: sources.length > 0,
      roll,
      setRoll,
      autoOpen,
      setAutoOpen,
    }),
    [openClip, resolve, clipStatus, sources.length, roll, autoOpen],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <ClipPlayerOverlay
        clip={clip}
        roster={roster}
        roll={roll}
        matchId={matchId}
        onRollChange={setRoll}
        onUpdateEventTime={onUpdateEventTime}
        onClose={() => setClip(null)}
      />
    </Ctx.Provider>
  );
}
