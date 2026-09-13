// Guided sequence (chain) state of the tagging workspace, extracted unchanged
// from the workspace component.
//
// It adds NO data model: every action is still saved by the normal commit
// path. The chain only remembers what the next tag should open with — the
// receiver as the next actor, the receipt point, the previous video end — plus
// the frozen timing snapshot taken the instant a tag starts and the digits
// typed for "receiver by shirt number".

import { useRef, useState } from "react";
import type { ReviewedEvent } from "./sequence-review";
import type { VideoStamp } from "@/lib/matches/video-sync";

export interface SequenceChain {
  count: number;
  closed: boolean;
  lastPlayerId: string | null;
  previousVideoEndMs: number | null;
  /** Display-only trail of the actions already saved in this chain. */
  trail: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** Where the ball was received — the start of the next action. */
  lastPoint: { x: number; y: number } | null;
  /** Saved actions of this chain, for the review card when it closes. */
  actions: ReviewedEvent[];
  startMs: number | null;
}

export interface TagStamp {
  stamp: VideoStamp | null;
  period: string;
  elapsedMs: number;
  minute: number;
  second: number;
}

export interface SequenceChainState {
  seqMode: boolean;
  setSeqMode: React.Dispatch<React.SetStateAction<boolean>>;
  chain: SequenceChain | null;
  setChain: React.Dispatch<React.SetStateAction<SequenceChain | null>>;
  /**
   * Only the immediately preceding action in the active guided sequence is a
   * valid timing boundary. Historical events later in the same video must not
   * prevent an analyst from returning to an earlier position to tag new work.
   */
  videoGuardMs: number | null;
  /**
   * Timestamp snapshot taken the instant a tag STARTS. Time spent completing
   * the tag must never advance the stored video/match timestamps, so every
   * commit reads this snapshot instead of the live clocks.
   */
  tagStampRef: React.MutableRefObject<TagStamp | null>;
  /** Digits typed for "receiver by shirt number" and when they were typed. */
  jerseyRef: React.MutableRefObject<{ text: string; at: number }>;
}

export function useSequenceChain(): SequenceChainState {
  const [seqMode, setSeqMode] = useState(false);
  const [chain, setChain] = useState<SequenceChain | null>(null);
  const tagStampRef = useRef<TagStamp | null>(null);
  const jerseyRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });

  return {
    seqMode,
    setSeqMode,
    chain,
    setChain,
    videoGuardMs: seqMode && chain ? chain.previousVideoEndMs : null,
    tagStampRef,
    jerseyRef,
  };
}
