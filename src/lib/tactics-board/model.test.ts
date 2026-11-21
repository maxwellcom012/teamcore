import { describe, expect, it } from "vitest";
import { removeItemsAt, fromDisplay, stageCameraAt, formationBoard, isSpotlit, markingPoints, setSpotlight, stageIndexAt, toDisplay, parseBoard, positionAt, serializeBoard, STAGE_SECONDS, sortRosterRows, type BoardDoc, type FormationMarking } from "./model";

const doc: BoardDoc = {
  version: 1, pitch: "full", style: "token",
  items: [{ id: "p", kind: "player" }],
  stages: [
    { positions: { p: { x: 0, y: 0 } }, arrows: [] },
    { positions: { p: { x: 10, y: 0 } }, arrows: [] },
  ],
};

describe("squad card ordering", () => {
  it("orders mixed selections goalkeeper, defenders, midfielders and attackers, then by position and shirt number", () => {
    const rows = [
      { name: "Striker", position: "ST", number: 9 },
      { name: "Right back", position: "RB", number: 2 },
      { name: "Keeper", position: "GK", number: 1 },
      { name: "Playmaker", position: "CAM", number: 10 },
      { name: "Centre back", position: "CB", number: 5 },
      { name: "Holding midfielder", position: "CDM", number: 6 },
      { name: "Winger", position: "LW", number: 11 },
    ];
    expect(sortRosterRows(rows).map((row) => row.position)).toEqual(["GK", "CB", "RB", "CDM", "CAM", "LW", "ST"]);
    expect(rows[0]?.position).toBe("ST");
  });
});

describe("batch item deletion", () => {
  it("deletes selected players and equipment together without touching other stages or unselected items", () => {
    const d = formationBoard("4-3-3", "4-4-2");
    const player = d.items.find((i) => i.kind === "player");
    if (!player) throw new Error("Missing formation player");
    d.items.push({ id: "cone-test", kind: "cone" });
    const first = d.stages[0];
    if (!first) throw new Error("Missing stage");
    first.positions["cone-test"] = { x: 30, y: 20 };
    d.stages = [structuredClone(first), structuredClone(first), structuredClone(first)];
    const before = structuredClone(d);
    removeItemsAt(d, 1, [player.id, "cone-test"]);
    const middle = d.stages[1];
    expect(middle?.positions[player.id]).toBeUndefined();
    expect(middle?.positions["cone-test"]).toBeUndefined();
    expect(middle?.positions).toEqual(Object.fromEntries(Object.entries(first.positions).filter(([id]) => id !== player.id && id !== "cone-test")));
    expect(d.stages[0]).toEqual(before.stages[0]);
    expect(d.stages[2]).toEqual(before.stages[2]);
    expect(d.items).toEqual(before.items);
  });
  it("removes unused shared definitions only after their final stage occurrence is deleted", () => {
    const d = structuredClone(doc);
    removeItemsAt(d, 0, ["p", "p", "missing"]);
    expect(d.items).toEqual([{ id: "p", kind: "player" }]);
    removeItemsAt(d, 1, ["p"]);
    expect(d.items).toEqual([]);
  });
});

describe("tactics board", () => {
  it("starts and ends exactly on stage positions", () => {
    expect(positionAt(doc, "p", 0)).toEqual({ x: 0, y: 0 });
    expect(positionAt(doc, "p", STAGE_SECONDS)).toEqual({ x: 10, y: 0 });
  });
  it("curves only when the player's own move is curved, never from a drawn arrow", () => {
    const arrowOnly = { ...doc, stages: [doc.stages[0], { ...doc.stages[1], arrows: [{ id: "a", kind: "run" as const, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, bend: 0.3 }] }] };
    expect(positionAt(arrowOnly, "p", STAGE_SECONDS / 2)!.y).toBeCloseTo(0);
    const curved = { ...doc, stages: [{ ...doc.stages[0], moves: { p: { bend: 0.3 } } }, doc.stages[1]] };
    expect(Math.abs(positionAt(curved, "p", STAGE_SECONDS / 2)!.y)).toBeGreaterThan(1);
  });
  it("round-trips saved boards", () => {
    expect(parseBoard(serializeBoard(doc))).toEqual(doc);
    expect(parseBoard("plain description")).toBeNull();
  });
  it("never returns an invalid stage index for out-of-range times", () => {
    expect(stageIndexAt(doc, -0.5)).toBe(0);
    expect(stageIndexAt(doc, 999)).toBe(1);
    expect(stageIndexAt(doc, Number.NaN)).toBe(0);
  });
  it("highlights a player in one stage only", () => {
    const d = setSpotlight(structuredClone(doc), 1, "p", true);
    expect(isSpotlit(d, 0, "p")).toBe(false);
    expect(isSpotlit(d, 1, "p")).toBe(true);
  });
  it("builds 11 v 11 formations", () => {
    expect(formationBoard("3-5-2", "5-4-1").items.filter((i) => i.kind === "player")).toHaveLength(22);
  });
  it("rotates the pitch so our attack points up", () => {
    expect(toDisplay({ x: 105, y: 34 }, true)).toEqual({ x: 34, y: 0 });
  });
});

describe("formation marking", () => {
  const marking: FormationMarking = { id: "back-line", itemIds: ["p", "q"], style: "line" };
  const d: BoardDoc = {
    ...doc,
    items: [...doc.items, { id: "q", kind: "player" }],
    markings: [marking],
    stages: [
      { positions: { p: { x: 0, y: 0 }, q: { x: 0, y: 10 } }, arrows: [] },
      { positions: { p: { x: 10, y: 0 }, q: { x: 10, y: 10 } }, arrows: [] },
    ],
  };

  it("keeps every linked player in the marking at each stage", () => {
    expect(markingPoints(d, marking, 1)).toEqual([{ x: 10, y: 0 }, { x: 10, y: 10 }]);
  });

  it("moves the marking with the players during playback", () => {
    expect(markingPoints(d, marking, 0, STAGE_SECONDS / 2)).toEqual([{ x: 5, y: 0 }, { x: 5, y: 10 }]);
  });

  it("saves the marking style without changing player positions", () => {
    const filled = { ...d, markings: [{ ...marking, style: "filled" as const }] };
    expect(parseBoard(serializeBoard(filled))?.markings?.[0].style).toBe("filled");
    expect(parseBoard(serializeBoard(filled))?.stages).toEqual(d.stages);
  });
});

describe("multi-stage playback", () => {
  it("plays every stage's move in sequence", () => {
    const d: BoardDoc = { version: 1, pitch: "full", style: "token", items: [{ id: "p", kind: "player" }], stages: [
      { positions: { p: { x: 0, y: 0 } }, arrows: [] },
      { positions: { p: { x: 10, y: 0 } }, arrows: [] },
      { positions: { p: { x: 10, y: 20 } }, arrows: [] },
    ] };
    expect(positionAt(d, "p", STAGE_SECONDS)).toEqual({ x: 10, y: 0 });
    expect(positionAt(d, "p", STAGE_SECONDS * 1.5)!.y).toBeCloseTo(10);
    expect(positionAt(d, "p", STAGE_SECONDS * 2)).toEqual({ x: 10, y: 20 });
  });
});

import { arrowFirstStage, isPulsed, rectDims, revealAt, setPulse, STAGE_SECONDS as S2, BOARD_COLORS } from "./model";
describe("board polish rules", () => {
  it("offers exactly ten colours", () => expect(BOARD_COLORS.length).toBe(10));
  it("pulse ring is per stage", () => {
    const d = { version: 1, pitch: "full", style: "token", items: [], stages: [{ positions: {}, arrows: [] }, { positions: {}, arrows: [] }] } as never;
    setPulse(d, 1, "p1", true);
    expect(isPulsed(d, 1, "p1")).toBe(true);
    expect(isPulsed(d, 0, "p1")).toBe(false);
  });
  it("carried drawings only animate in their first stage", () => {
    const a = { id: "a", kind: "zone" as const, from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, bend: 0 };
    const b = { ...a, id: "b", origin: "a" };
    const d = { version: 1, pitch: "full", style: "token", items: [], stages: [{ positions: {}, arrows: [a] }, { positions: {}, arrows: [b] }] } as never;
    expect(arrowFirstStage(d, 1, b)).toBe(0);
    expect(revealAt(1, S2)).toBe(0);
    expect(revealAt(1, S2 + 5)).toBe(1);
  });
  it("drill area reports metres", () => expect(rectDims({ x: 10, y: 10 }, { x: 30, y: 25 })).toEqual({ w: 20, h: 15, area: 300 }));
  it("each stage can keep its own camera, others use the default", () => {
    const d: BoardDoc = { ...structuredClone(doc), stages: [
      { positions: {}, arrows: [], camera: { mode: "box" } },
      { positions: {}, arrows: [] },
      { positions: {}, arrows: [], camera: { mode: "custom", center: { x: 80, y: 30 }, k: 1.6 } },
    ] };
    expect(stageCameraAt(d, 0, "ball").mode).toBe("box");
    expect(stageCameraAt(d, 1, "ball").mode).toBe("ball");
    expect(stageCameraAt(d, 2, "off")).toEqual({ mode: "custom", center: { x: 80, y: 30 }, k: 1.6 });
    expect(serializeBoard(d)).toContain('"camera"');
  });
  it("display coordinates convert back to pitch metres", () => {
    const p = { x: 70, y: 20 };
    expect(fromDisplay(toDisplay(p, true), true)).toEqual(p);
  });
});

import { moveStage, pushTrail, ballLift as lift2 } from "./model";
describe("stage order, trail and lofted pass", () => {
  it("moves a stage earlier", () => {
    const d = { stages: [{ positions: { a: { x: 1, y: 0 } }, arrows: [] }, { positions: { a: { x: 2, y: 0 } }, arrows: [] }] } as never as BoardDoc;
    moveStage(d, 1, 0);
    expect(d.stages[0].positions.a.x).toBe(2);
  });
  it("trail never bridges a jump and stays empty-ish for a still ball", () => {
    const tr = [{ x: 0, y: 34 }];
    pushTrail(tr, { x: 40, y: 34 });
    expect(tr).toEqual([{ x: 40, y: 34 }]);
    pushTrail(tr, { x: 40, y: 34 });
    expect(tr.length).toBe(1);
  });
  it("a high long ball rises even over a short distance", () => {
    const a = { x: 10, y: 10 }, b = { x: 25, y: 10 };
    const d = { version: 1, pitch: "full", style: "token", items: [{ id: "ball", kind: "ball" }], stages: [
      { positions: { ball: a }, arrows: [], moves: { ball: { bend: 0, lofted: true } } }, { positions: { ball: b }, arrows: [] }] } as BoardDoc;
    expect(lift2(d, STAGE_SECONDS / 2)).toBeGreaterThan(0.5);
    d.stages[0].moves!.ball.lofted = false;
    expect(lift2(d, STAGE_SECONDS / 2)).toBe(0);
  });
});

import { contrastInk, velocityAt } from "./model";
describe("carrying the ball and stopping", () => {
  it("keeps a ball at the player's feet throughout his curved run", () => {
    const d: BoardDoc = {
      version: 1, pitch: "full", style: "token",
      items: [{ id: "p", kind: "player" }, { id: "ball", kind: "ball" }],
      stages: [
        { positions: { p: { x: 10, y: 10 }, ball: { x: 11, y: 10 } }, arrows: [], moves: { p: { bend: 0.3 } } },
        { positions: { p: { x: 30, y: 10 }, ball: { x: 31, y: 10 } }, arrows: [] },
      ],
    };
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const p = positionAt(d, "p", STAGE_SECONDS * fraction);
      const ball = positionAt(d, "ball", STAGE_SECONDS * fraction);
      expect(p).not.toBeNull(); expect(ball).not.toBeNull();
      expect((ball?.x ?? NaN) - (p?.x ?? NaN)).toBeCloseTo(1);
      expect(ball?.y).toBeCloseTo(p?.y ?? NaN);
    }
  });
  it("has zero velocity after a pass arrives and at the end of playback", () => {
    const d: BoardDoc = { ...doc, items: [{ id: "p", kind: "ball" }] };
    expect(velocityAt(d, "p", STAGE_SECONDS * 0.9)).toEqual({ x: 0, y: 0 });
    expect(velocityAt(d, "p", STAGE_SECONDS + 0.1)).toEqual({ x: 0, y: 0 });
  });
});
describe("kit number contrast", () => {
  it("dark numbers on white/yellow, white on dark blue/red", () => {
    expect(contrastInk("#ffffff")).toBe("#0f172a");
    expect(contrastInk("#facc15")).toBe("#0f172a");
    expect(contrastInk("#3b82f6")).toBe("#ffffff");
    expect(contrastInk("#ef4444")).toBe("#ffffff");
  });
});

import { editArrowForward, removeArrowForward, removeArrowAt } from "./model";
describe("drawing edits carry forward", () => {
  const mk = () => {
    const a = { id: "a", kind: "area" as const, from: { x: 10, y: 10 }, to: { x: 30, y: 25 }, bend: 0, color: "#fff" };
    return { version: 1, pitch: "full", style: "token", items: [], stages: [0, 1, 2, 3, 4].map((i) => ({ positions: {}, arrows: [i === 0 ? { ...a } : { ...structuredClone(a), id: `c${i}`, origin: "a" }] })) } as unknown as BoardDoc;
  };
  it("colour, size and position changed in stage 1 reach stages 2-5", () => {
    const d = mk();
    editArrowForward(d, 0, "a", { color: "#f00", from: { x: 5, y: 5 }, to: { x: 40, y: 30 } });
    for (const s of d.stages) expect(s.arrows[0]).toMatchObject({ color: "#f00", from: { x: 5, y: 5 }, to: { x: 40, y: 30 } });
  });
  it("an edit in stage 3 leaves stages 1-2 unchanged", () => {
    const d = mk();
    editArrowForward(d, 2, "c2", { color: "#00f" });
    expect(d.stages.map((s) => s.arrows[0].color)).toEqual(["#fff", "#fff", "#00f", "#00f", "#00f"]);
  });
  it("a later stage changed on purpose keeps its own value", () => {
    const d = mk();
    editArrowForward(d, 3, "c3", { color: "#0f0" });
    editArrowForward(d, 0, "a", { color: "#f00" });
    expect(d.stages.map((s) => s.arrows[0].color)).toEqual(["#f00", "#f00", "#f00", "#0f0", "#0f0"]);
  });
  it("deleting in stage 2 removes it from stage 2 onward only", () => {
    const d = mk();
    removeArrowForward(d, 1, "c1");
    expect(d.stages.map((s) => s.arrows.length)).toEqual([1, 0, 0, 0, 0]);
  });
  it("deleting in stage 5 removes it from stage 5 only", () => {
    const d = mk();
    removeArrowAt(d, 4, "c4");
    expect(d.stages.map((s) => s.arrows.length)).toEqual([1, 1, 1, 1, 0]);
  });
});

import { textEntrance, textStyleOf } from "./model";
describe("text callout badges", () => {
  it("legacy painted text keeps its look", () => {
    expect(textStyleOf({ text3d: true })).toBe("painted");
    expect(textStyleOf({})).toBe("plain");
    expect(textStyleOf({ textStyle: "pill", text3d: false })).toBe("pill");
  });
  it("pop and slide start hidden and end in place", () => {
    for (const fx of ["pop", "slide"] as const) {
      expect(textEntrance(fx, 0).op).toBe(0);
      const end = textEntrance(fx, 1);
      expect(end.op).toBe(1); expect(end.scale).toBeCloseTo(1); expect(end.dx).toBeCloseTo(0);
    }
  });
});

import { convexHull, overloadCount, overloadHull, overloadLabel } from "./model";
describe("overload zones", () => {
  const doc: BoardDoc = {
    version: 1, pitch: "full", style: "token",
    items: [
      { id: "a", kind: "player", team: "home" }, { id: "b", kind: "player", team: "home" }, { id: "k", kind: "player", team: "gk" },
      { id: "x", kind: "player", team: "away" }, { id: "y", kind: "player", team: "away" }, { id: "c", kind: "cone" },
    ],
    stages: [{ positions: {}, arrows: [] }],
  };
  const m: FormationMarking = { id: "o", itemIds: ["a", "b", "k", "x", "y", "c"], style: "overload" };
  it("counts our players (goalkeeper included) against opponents, ignoring equipment", () => {
    expect(overloadCount(doc, m)).toEqual({ ours: 3, theirs: 2 });
    expect(overloadLabel(doc, m)).toBe("3 v 2");
  });
  it("custom badge text replaces the automatic count; one side only shows a player count", () => {
    expect(overloadLabel(doc, { ...m, label: "Overload left" })).toBe("Overload left");
    expect(overloadLabel(doc, { ...m, itemIds: ["a", "b"] })).toBe("2 players");
  });
  it("hull keeps every player inside with the padding margin", () => {
    const pts = [{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 15, y: 18 }, { x: 15, y: 12 }];
    expect(convexHull(pts)).toHaveLength(3);
    const hull = overloadHull(pts, 2.6);
    const xs = hull.map((p) => p.x), ys = hull.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(7.4, 1);
    expect(Math.max(...xs)).toBeCloseTo(22.6, 1);
    expect(Math.min(...ys)).toBeCloseTo(7.4, 1);
    expect(Math.max(...ys)).toBeCloseTo(20.6, 1);
  });
});

import { removeMarkingAt, markingVisibleAt } from "./model";
describe("marking deletion is per stage", () => {
  const mk = () => ({ version: 1, pitch: "full", style: "token", items: [], stages: [0, 1, 2, 3, 4].map(() => ({ positions: {}, arrows: [] })), markings: [{ id: "o", itemIds: ["a", "b"], style: "overload", startStage: 1 }] } as unknown as BoardDoc);
  it("deleting in stages 4 and 5 keeps it in stages 2 and 3", () => {
    const d = mk();
    removeMarkingAt(d, 3, "o"); removeMarkingAt(d, 4, "o");
    expect([0, 1, 2, 3, 4].map((i) => markingVisibleAt(d.markings![0], i))).toEqual([false, true, true, false, false]);
  });
  it("removed entirely once deleted from every stage it showed in", () => {
    const d = mk();
    [1, 2, 3, 4].forEach((i) => removeMarkingAt(d, i, "o"));
    expect(d.markings).toEqual([]);
  });
});

describe("markingRevealAt", () => {
  it("draws in on its first stage, stays solid across shown stages, fades before a hidden stage", async () => {
    const { markingRevealAt, STAGE_SECONDS: S } = await import("./model");
    const m = { id: "m", itemIds: [], style: "overload" as const, startStage: 1, hiddenStages: [3] };
    expect(markingRevealAt(m, 0.5 * S, 5)).toBe(0);
    expect(markingRevealAt(m, 1 * S, 5)).toBe(0);
    expect(markingRevealAt(m, 2.1 * S, 5)).toBe(1);
    expect(markingRevealAt(m, 3 * S - 0.01, 5)).toBeLessThan(0.1);
    expect(markingRevealAt(m, 3.5 * S, 5)).toBe(0);
  });
});

import { snapToGuides as snapG, toggleGlowLine as toggleG } from "./model";
describe("smart guides", () => {
  it("snaps onto a teammate's line within 0.7 m", () => {
    const r = snapG({ x: 40.5, y: 20 }, [{ x: 40, y: 60 }]);
    expect(r.p.x).toBe(40);
    expect(r.gx).toBe(40);
  });
  it("does not snap beyond tolerance", () => {
    const r = snapG({ x: 41, y: 20 }, [{ x: 40, y: 60 }]);
    expect(r.gx).toBeUndefined();
    expect(r.p.x).toBe(41);
  });
  it("snaps to halfway line", () => {
    expect(snapG({ x: 52.9, y: 30 }, []).p.x).toBe(52.5);
  });
});
describe("pitch line glow", () => {
  it("toggles only in the given stage", () => {
    const doc = { stages: [{ positions: {}, arrows: [] }, { positions: {}, arrows: [] }] } as never;
    toggleG(doc, 1, "halfway");
    expect((doc as { stages: { glowLines?: string[] }[] }).stages[1]?.glowLines).toEqual(["halfway"]);
    expect((doc as { stages: { glowLines?: string[] }[] }).stages[0]?.glowLines).toBeUndefined();
  });
});

import { offsideState as offS, type BoardItem as BI } from "./model";
describe("offside line", () => {
  const items: BI[] = [
    { id: "gk2", kind: "player", team: "away" }, { id: "d1", kind: "player", team: "away" }, { id: "d2", kind: "player", team: "away" },
    { id: "f1", kind: "player", team: "home" }, { id: "f2", kind: "player", team: "home" }, { id: "b", kind: "ball" },
  ];
  const pos: Record<string, { x: number; y: number }> = { gk2: { x: 103, y: 34 }, d1: { x: 80, y: 30 }, d2: { x: 76, y: 40 }, f1: { x: 82, y: 32 }, f2: { x: 78, y: 20 }, b: { x: 60, y: 34 } };
  const at = (id: string) => pos[id] ?? null;
  it("uses the second-last defender and flags attackers beyond it", () => {
    const r = offS(items, at, "right");
    expect(r?.x).toBe(80);
    expect(r?.offside).toEqual(["f1"]);
  });
  it("is never behind the ball", () => {
    const r = offS(items, (id) => (id === "b" ? { x: 90, y: 34 } : at(id)), "right");
    expect(r?.x).toBe(90);
    expect(r?.offside).toEqual([]);
  });
  it("never inside the attackers' own half", () => {
    const r = offS(items, (id) => (id.startsWith("d") ? { x: 40, y: 34 } : id === "gk2" ? { x: 45, y: 34 } : id === "b" ? { x: 30, y: 34 } : at(id)), "right");
    expect(r?.x).toBe(52.5);
  });
});

import { coverShadow as cs } from "./model";
describe("cover shadow", () => {
  it("points directly away from the ball", () => {
    const r = cs({ x: 40, y: 34 }, { x: 50, y: 34 });
    expect(r?.tip.x).toBeCloseTo(68);
    expect(r?.tip.y).toBeCloseTo(34);
  });
  it("narrows with distance from the ball", () => {
    expect(cs({ x: 40, y: 34 }, { x: 44, y: 34 })!.half).toBeGreaterThan(cs({ x: 40, y: 34 }, { x: 60, y: 34 })!.half);
  });
  it("is absent when the player is on the ball", () => {
    expect(cs({ x: 40, y: 34 }, { x: 40.5, y: 34 })).toBeNull();
  });
});

import { setScan as sScan, angleTo as aTo } from "./model";
describe("scan cone", () => {
  it("normalises the stored angle and removes it when off", () => {
    const d = { stages: [{ positions: {}, arrows: [] }] } as never as { stages: { scans?: Record<string, number> }[] };
    sScan(d as never, 0, "p1", -90);
    expect(d.stages[0]?.scans).toEqual({ p1: 270 });
    sScan(d as never, 0, "p1", null);
    expect(d.stages[0]?.scans).toBeUndefined();
  });
  it("points towards a target", () => {
    expect(aTo({ x: 0, y: 0 }, { x: 0, y: 5 })).toBeCloseTo(90);
  });
});
