// Phase 7.7 — simplified professional tagging workflow.
//
// The analyst tags action, player, location, outcome and receiver. No tactical
// phase is ever asked for; the Sequence Engine derives phases from the tags.

import { describe, expect, it } from "vitest";

import {
  RECEIVER_MAX_DISTANCE,
  receiverCandidatesNear,
  suggestReceiver,
} from "@/lib/matches/receiver-suggestion";
import {
  blockingIssues,
  canSaveTag,
  validateTagging,
} from "@/lib/matches/tagging-validation";
import { isTypingTarget, videoShortcutFor } from "@/lib/matches/tagging-shortcuts";
import {
  continuesSequence,
  nextBallCarrier,

  needsSequenceReceiver,
  preserveSequenceStart,
} from "@/lib/matches/sequence-tagging-chain";
import { reconstructSequences, type SequenceInputEvent } from "@/lib/sequences";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";

const LINEUP = [
  { playerId: "gk", x: 6, y: 50 },
  { playerId: "cb", x: 20, y: 38 },
  { playerId: "cm", x: 52, y: 50 },
  { playerId: "cm2", x: 56, y: 56 },
  { playerId: "st", x: 82, y: 50 },
];

describe("receiver suggestion from the pass arrival point", () => {
  it("proposes the clearly nearest teammate as confident", () => {
    const s = suggestReceiver({ x: 82, y: 52 }, LINEUP, { excludePlayerId: "cm" });
    expect(s?.playerId).toBe("st");
    expect(s?.confidence).toBe("confident");
  });

  it("marks the suggestion uncertain when two teammates are equally close", () => {
    const s = suggestReceiver({ x: 54, y: 53 }, LINEUP);
    expect(s?.confidence).toBe("uncertain");
    expect(s?.candidates.length).toBeGreaterThan(1);
  });

  it("never proposes the passer himself", () => {
    const s = suggestReceiver({ x: 82, y: 50 }, LINEUP, { excludePlayerId: "st" });
    expect(s?.playerId).not.toBe("st");
  });

  it("proposes nobody when the ball arrived far from every teammate", () => {
    expect(suggestReceiver({ x: 99, y: 2 }, LINEUP)).toBeNull();
  });

  it("proposes nobody without an arrival point — no guessing", () => {
    expect(suggestReceiver({ x: null, y: null }, LINEUP)).toBeNull();
  });

  it("orders candidates by distance and keeps them within range", () => {
    const near = receiverCandidatesNear({ x: 52, y: 50 }, LINEUP);
    expect(near[0]!.playerId).toBe("cm");
    expect(near.every((c) => c.distance <= RECEIVER_MAX_DISTANCE)).toBe(true);
  });
});

describe("tagging validation", () => {
  const passRequirements = {
    needsPlayer: true,
    needsStart: true,
    needsEnd: true,
    needsReceiver: true,
    outcomeRequired: true,
    outcomeChoices: 2,
  };

  it("lists everything a new pass still needs", () => {
    const issues = validateTagging({}, passRequirements);
    expect(issues.map((i) => i.field)).toEqual([
      "player",
      "start",
      "end",
      "receiver",
      "outcome",
    ]);
  });

  it("blocks saving until required fields are present", () => {
    expect(canSaveTag(validateTagging({}, passRequirements))).toBe(false);
    expect(
      canSaveTag(
        validateTagging(
          {
            playerId: "p1",
            xStart: 30,
            xEnd: 55,
            relatedPlayerId: "p2",
            outcome: "successful",
          },
          passRequirements,
        ),
      ),
    ).toBe(true);
  });

  it("does not ask for manual moments — timing is captured automatically", () => {
    const issues = validateTagging(
      { playerId: "p1", xStart: 30, videoAttached: true, videoStartMs: null, videoEndMs: null },
      { needsPlayer: true, needsStart: true },
    );
    expect(issues.some((i) => i.field === "video" || i.field === "videoEnd")).toBe(false);
    expect(canSaveTag(issues)).toBe(true);
  });

  it("accepts automatically captured moments in order", () => {
    const issues = validateTagging(
      {
        playerId: "p1",
        xStart: 30,
        videoAttached: true,
        videoStartMs: 42_000,
        videoEndMs: 44_500,
        previousVideoEndMs: 40_000,
      },
      { needsPlayer: true, needsStart: true },
    );
    expect(issues).toHaveLength(0);
  });

  it("allows tagging while the video is paused (same start and end frame)", () => {
    expect(
      canSaveTag(
        validateTagging(
          { playerId: "p1", xStart: 30, videoAttached: true, videoStartMs: 42_000, videoEndMs: 42_000 },
          { needsPlayer: true, needsStart: true },
        ),
      ),
    ).toBe(true);
  });

  it("blocks an end moment that runs backwards", () => {
    expect(
      canSaveTag(
        validateTagging(
          { playerId: "p1", xStart: 30, videoAttached: true, videoStartMs: 42_000, videoEndMs: 41_000 },
          { needsPlayer: true, needsStart: true },
        ),
      ),
    ).toBe(false);
  });

  it("allows the next pass to start exactly when the previous pass ended", () => {
    const issues = validateTagging(
      {
        playerId: "p1",
        xStart: 30,
        videoAttached: true,
        videoStartMs: 42_000,
        videoEndMs: 45_000,
        previousVideoEndMs: 42_000,
      },
      { needsPlayer: true, needsStart: true },
    );
    expect(issues).toHaveLength(0);
  });

  it("blocks a chained action that starts before the previous pass ended", () => {
    expect(
      canSaveTag(
        validateTagging(
          {
            playerId: "p1",
            xStart: 30,
            videoAttached: true,
            videoStartMs: 41_999,
            videoEndMs: 43_000,
            previousVideoEndMs: 42_000,
          },
          { needsPlayer: true, needsStart: true },
        ),
      ),
    ).toBe(false);
  });


  it("never asks for a tactical phase", () => {
    const fields = validateTagging({}, passRequirements).map((i) => i.field);
    expect(fields).not.toContain("phase");
  });

  it("does not require coordinates for events that do not use them", () => {
    expect(validateTagging({ playerId: "p1" }, { needsPlayer: true })).toHaveLength(0);
  });
});

describe("keyboard shortcuts", () => {
  it("maps space and arrows to video control", () => {
    expect(videoShortcutFor({ code: "Space" })).toBe("toggle-play");
    expect(videoShortcutFor({ key: "ArrowLeft" })).toBe("seek-back");
    expect(videoShortcutFor({ key: "ArrowRight" })).toBe("seek-forward");
    expect(videoShortcutFor({ key: "k" })).toBeNull();
  });

  it("never fires while typing in an input, textarea or rich text field", () => {
    const input = { tagName: "INPUT", closest: () => null } as unknown as EventTarget;
    const textarea = { tagName: "TEXTAREA", closest: () => null } as unknown as EventTarget;
    const rich = {
      tagName: "DIV",
      isContentEditable: true,
      closest: () => null,
    } as unknown as EventTarget;
    for (const target of [input, textarea, rich]) {
      expect(isTypingTarget(target)).toBe(true);
      expect(videoShortcutFor({ code: "Space", target })).toBeNull();
    }
    const pitch = { tagName: "DIV", closest: () => null } as unknown as EventTarget;
    expect(isTypingTarget(pitch)).toBe(false);
    expect(videoShortcutFor({ code: "Space", target: pitch })).toBe("toggle-play");
  });
});

describe("guided sequence action hand-off", () => {
  it("keeps the receiver, receive point and shared video boundary when the action type changes", () => {
    expect(
      preserveSequenceStart({
        playerId: "michira",
        xStart: 58,
        yStart: 42,
        videoStartMs: 62_000,
      }),
    ).toEqual({
      playerId: "michira",
      xStart: 58,
      yStart: 42,
      videoStartMs: 62_000,
      videoEndMs: null,
    });
  });

  it.each(["pass", "pass_key", "through_ball", "cross", "long_ball"])(
    "requires and uses a receiver for successful %s actions inside sequence mode",
    (eventType) => {
      expect(needsSequenceReceiver(eventType, true)).toBe(true);
      expect(continuesSequence(eventType, "successful", "receiver")).toBe(true);
      expect(continuesSequence(eventType, "unsuccessful", "receiver")).toBe(false);
    },
  );

  it("treats a shot as the terminal action of the same sequence", () => {
    expect(needsSequenceReceiver("shot", true)).toBe(false);
    expect(continuesSequence("shot", "on_target", null)).toBe(false);
    expect(nextBallCarrier("shot", "on_target", "p1", null)).toBeNull();
  });

  it("keeps the chain alive through a successful carry, with the same player", () => {
    expect(needsSequenceReceiver("dribble", true)).toBe(false);
    expect(continuesSequence("dribble", "successful", null)).toBe(true);
    expect(nextBallCarrier("dribble", "successful", "p2", null)).toBe("p2");
  });

  it("keeps a carry with a configured neutral result in the open chain", () => {
    expect(continuesSequence("dribble", "neutral", null)).toBe(true);
    expect(nextBallCarrier("dribble", "neutral", "p2", null)).toBe("p2");
  });

  it("ends the chain when the carry was lost", () => {
    expect(continuesSequence("dribble", "unsuccessful", null)).toBe(false);
    expect(nextBallCarrier("dribble", "unsuccessful", "p2", null)).toBeNull();
  });

  it("hands the ball to the tagged receiver after a pass", () => {
    expect(nextBallCarrier("pass", "successful", "p1", "p2")).toBe("p2");
    expect(nextBallCarrier("pass", "successful", "p1", null)).toBeNull();
  });

  it("does not add sequence-only receiver requirements outside sequence mode", () => {
    expect(needsSequenceReceiver("cross", false)).toBe(false);
    expect(needsSequenceReceiver("long_ball", false)).toBe(false);
  });

});

describe("historical compatibility — phases stay derived", () => {
  const ORIENTATION: PeriodOrientationConfig = { firstHalf: "btt", secondHalf: "ttb" };
  const ev = (p: Partial<SequenceInputEvent>): SequenceInputEvent => ({
    id: p.id ?? "x",
    match_id: "m1",
    period: "first_half",
    minute: 10,
    second: 0,
    event_type: "pass",
    outcome: "successful",
    player_id: "p1",
    side: "own",
    x_start: 30,
    y_start: 50,
    x_end: 45,
    y_end: 50,
    ...p,
  });

  it("classifies a sequence from the tagged actions alone, with no phase metadata", () => {
    const { sequences } = reconstructSequences({
      events: [
        ev({ id: "a", event_type: "turnover_won", outcome: "neutral", x_start: 18, second: 1 }),
        ev({ id: "b", x_start: 25, x_end: 50, second: 3 }),
        ev({ id: "c", x_start: 50, x_end: 80, second: 6 }),
        ev({
          id: "d",
          event_type: "shot",
          outcome: "on_target",
          x_start: 88,
          y_start: 50,
          x_end: 100,
          second: 9,
        }),
      ],
      orientation: ORIENTATION,
    });
    expect(sequences).toHaveLength(1);
    expect(sequences[0]!.sequence_type).toBeTruthy();
    expect(sequences[0]!.metrics.shots).toBe(1);
    expect(sequences[0]!.startKnown).toBe(true);
  });
});
