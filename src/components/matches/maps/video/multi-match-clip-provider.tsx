// Cross-match clip player — used by Player Analysis, where events come from
// MANY matches instead of one workspace match.
//
// It deliberately reuses the SAME clip resolution (`resolveClip`), the SAME
// session object-URL registry and the SAME <ClipPlayerOverlay> as the Tagging
// Workspace and the Visualization Center. The only difference is that video
// source rows are fetched lazily per match, the first time an analyst asks for
// a clip in that match — no video element or source list is loaded up front.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { listVideoSources } from "@/lib/match-video.functions";
import { getSessionVideoUrl } from "@/components/matches/tagging/video/video-session-urls";
import {
  DEFAULT_CLIP_ROLL,
  hasVideoTiming,
  resolveClip,
  type ClipRoll,
  type ResolvedClip,
} from "@/lib/matches/video-clip";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { ClipPlayerOverlay } from "./clip-player-overlay";

export interface MultiMatchClipCtx {
  /** Always opens the overlay; it explains itself when nothing is playable. */
  openClip: (matchId: string, event: OverlayEvent) => void;
  closeClip: () => void;
  /** Currently open event id, so maps can keep the selection visible. */
  openEventId: string | null;
  roll: ClipRoll;
}

const Ctx = createContext<MultiMatchClipCtx | null>(null);

export function useMultiMatchClip(): MultiMatchClipCtx | null {
  return useContext(Ctx);
}

export function MultiMatchClipProvider({
  roster,
  children,
  /**
   * Optional source reader. Staff surfaces use the default staff server fn;
   * the player self-view passes its own participation-verified reader so a
   * player can play their own moments without staff permissions.
   */
  sourceKey = "match-video-sources",
  readSources,
  exactSourceOnly = false,
}: {
  roster: Map<string, RosterPlayer>;
  children: ReactNode;
  sourceKey?: string;
  readSources?: (matchId: string) => Promise<VideoSourceRow[]>;
  /** Evidence workspaces must never fall back to a period source. */
  exactSourceOnly?: boolean;
}) {
  const qc = useQueryClient();
  const fetchSources = useServerFn(listVideoSources);
  const [roll, setRoll] = useState<ClipRoll>(DEFAULT_CLIP_ROLL);
  const [clip, setClip] = useState<ResolvedClip | null>(null);
  const [clipMatchId, setClipMatchId] = useState<string | null>(null);

  const sessionUrl = useCallback(
    (source: VideoSourceRow) => getSessionVideoUrl(source.match_id, source.period),
    [],
  );

  const openClip = useCallback(
    (matchId: string, event: OverlayEvent) => {
      setClipMatchId(matchId);
      if (!hasVideoTiming(event)) {
        setClip(resolveClip({ event, sources: [], sessionUrl, roll }));
        return;
      }
      void (async () => {
        let sources: VideoSourceRow[] = [];
        try {
          sources = (await qc.fetchQuery({
            queryKey: [sourceKey, matchId] as const,
            queryFn: () =>
              readSources
                ? readSources(matchId)
                : (fetchSources({ data: { matchId } }) as unknown as Promise<
                    VideoSourceRow[]
                  >),
            staleTime: 60_000,
          })) as unknown as VideoSourceRow[];
        } catch {
          sources = [];
        }
        if (exactSourceOnly) sources = sources.filter((source) =>
          !!event.video_source_id && source.id === event.video_source_id && source.match_id === matchId && source.kind !== "local_file");
        setClip(resolveClip({ event: exactSourceOnly ? { ...event, period: undefined } : event, sources, sessionUrl, roll }));
      })();
    },
    [qc, fetchSources, readSources, sourceKey, sessionUrl, roll, exactSourceOnly],
  );


  const value = useMemo<MultiMatchClipCtx>(
    () => ({ openClip, closeClip: () => setClip(null), openEventId: clip?.event.id ?? null, roll }),
    [openClip, clip, roll],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <ClipPlayerOverlay
        clip={clip}
        roster={roster}
        roll={roll}
        matchId={clipMatchId}
        onRollChange={setRoll}
        onClose={() => setClip(null)}
      />
    </Ctx.Provider>
  );
}
