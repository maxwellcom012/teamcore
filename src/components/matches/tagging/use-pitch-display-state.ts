// Display-only pitch/video view state of the tagging workspace, extracted
// unchanged from the workspace component.
//
// * periodLock       — show only the half currently on the clock
// * tagsVisible/dimOld — marker clutter controls
// * directionOverride  — attacking direction chosen on this screen, which wins
//                        over the stored match value until it is saved
//
// None of this touches tagged data or coordinates; it only decides what the
// analyst sees.

import { useState } from "react";
import type { AttackDirectionMap } from "@/components/matches/maps/map-engine/orient-events";

export interface PitchDisplayState {
  periodLock: boolean;
  setPeriodLock: React.Dispatch<React.SetStateAction<boolean>>;
  tagsVisible: boolean;
  setTagsVisible: React.Dispatch<React.SetStateAction<boolean>>;
  dimOld: boolean;
  setDimOld: React.Dispatch<React.SetStateAction<boolean>>;
  directionOverride: AttackDirectionMap | null;
  setDirectionOverride: React.Dispatch<React.SetStateAction<AttackDirectionMap | null>>;
}

export function usePitchDisplayState(): PitchDisplayState {
  // Period isolation: while tagging the second half the analyst must not see
  // first-half events overlapping the pitch or the timeline. On by default.
  const [periodLock, setPeriodLock] = useState(true);
  const [tagsVisible, setTagsVisible] = useState(true);
  const [dimOld, setDimOld] = useState(false);
  const [directionOverride, setDirectionOverride] = useState<AttackDirectionMap | null>(null);

  return {
    periodLock,
    setPeriodLock,
    tagsVisible,
    setTagsVisible,
    dimOld,
    setDimOld,
    directionOverride,
    setDirectionOverride,
  };
}
