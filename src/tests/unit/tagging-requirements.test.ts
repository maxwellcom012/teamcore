// New tags must carry the context the analysis depends on. Historical rows are
// never re-validated or rewritten — the gaps in old data are reported by
// Analysis Readiness instead.

import { describe, expect, it } from "vitest";
import { receiverRequired } from "@/lib/matches/receiver-requirement";
import {
  continuesSequence,
  nextBallCarrier,
} from "@/lib/matches/sequence-tagging-chain";
import {
  bodyPartRequired,
  defaultSetPiece,
  setPieceRequired,
} from "@/lib/matches/shot-context-requirement";
import { blockingIssues, validateTagging } from "@/lib/matches/tagging-validation";

describe("receiver requirement", () => {
  it("requires a receiver for a successful pass, sequence or not", () => {
    expect(receiverRequired("pass", false, "successful")).toBe(true);
    expect(receiverRequired("cross", false, "successful")).toBe(true);
    expect(receiverRequired("through_ball", false, "successful")).toBe(true);
  });

  it("leaves a failed pass to the event configuration", () => {
    // `pass` is configured to always name a receiver, so nothing here relaxes
    // it. A pass-family action that is NOT configured that way is only asked
    // for a receiver when it actually reached someone.
    expect(receiverRequired("long_ball", false, "unsuccessful")).toBe(false);
    expect(receiverRequired("long_ball", false, "successful")).toBe(true);
  });

  it("still requires it while a guided sequence is being built", () => {
    expect(receiverRequired("pass", true, null)).toBe(true);
  });

  it("never asks a shot for a receiver", () => {
    expect(receiverRequired("shot", true, "successful")).toBe(false);
  });
});

describe("shot context requirement", () => {
  it("asks for the body part on every attempt", () => {
    expect(bodyPartRequired("shot")).toBe(true);
    expect(bodyPartRequired("goal")).toBe(true);
    expect(bodyPartRequired("penalty")).toBe(true);
    expect(bodyPartRequired("pass")).toBe(false);
  });

  it("asks how the ball came into play for shots and goals", () => {
    expect(setPieceRequired("shot")).toBe(true);
    expect(setPieceRequired("goal")).toBe(true);
    expect(setPieceRequired("tackle")).toBe(false);
  });

  it("knows a penalty's own restart without asking", () => {
    expect(defaultSetPiece("penalty")).toBe("penalty");
    expect(defaultSetPiece("shot")).toBeNull();
  });
});

describe("validateTagging", () => {
  it("blocks a shot saved without a body part or a restart", () => {
    const issues = validateTagging(
      { playerId: "p1", xStart: 90 },
      { needsBodyPart: true, needsSetPiece: true },
    );
    const fields = blockingIssues(issues).map((i) => i.field);
    expect(fields).toContain("bodyPart");
    expect(fields).toContain("setPiece");
  });

  it("passes once the shot context is filled in", () => {
    const issues = validateTagging(
      { playerId: "p1", xStart: 90, bodyPart: "right_foot", setPiece: "open_play" },
      { needsBodyPart: true, needsSetPiece: true },
    );
    expect(blockingIssues(issues)).toEqual([]);
  });

  it("blocks a successful pass with no receiver named", () => {
    const issues = validateTagging(
      { playerId: "p1", xStart: 30, xEnd: 60, outcome: "successful" },
      { needsReceiver: true },
    );
    expect(blockingIssues(issues).map((i) => i.field)).toContain("receiver");
  });
});

describe("played restarts", () => {
  it("asks who received a successful free kick, corner or throw-in", () => {
    expect(receiverRequired("free_kick", false, "successful")).toBe(true);
    expect(receiverRequired("corner_won", false, "successful")).toBe(true);
    expect(receiverRequired("throw_in", false, "successful")).toBe(true);
    expect(receiverRequired("goal_kick", false, "successful")).toBe(true);
  });

  it("does not invent a receiver for a restart that did not reach anyone", () => {
    expect(receiverRequired("free_kick", false, "unsuccessful")).toBe(false);
  });

  it("keeps the sequence alive through a played restart", () => {
    expect(continuesSequence("free_kick", "successful", "p2")).toBe(true);
    expect(nextBallCarrier("free_kick", "successful", "p1", "p2")).toBe("p2");
    expect(continuesSequence("throw_in", "successful", null)).toBe(false);
    expect(continuesSequence("corner_won", "unsuccessful", "p2")).toBe(false);
  });
});
