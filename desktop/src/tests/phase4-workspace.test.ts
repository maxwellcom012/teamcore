import { describe, expect, it } from "vitest";
import { defaultWorkspace, factoryLayout, restoreWorkspace, serializeWorkspace, WORKSPACE_IDS } from "../ui/workspace";
import { comboOf, isTypingTarget, shortcutCatalogue, shortcutConflicts } from "../core/shortcuts/registry";
import { matchesMediaFilter, mediaStatus } from "../core/proxy/status";
import type { ProxyJob } from "../core/proxy/model";
import { TOOLS } from "../editor/tools";

describe("phase 4 workspaces", () => {
  it("every workspace is a different, usable arrangement", () => {
    const shapes = WORKSPACE_IDS.map((id) => { const { media, inspector, tools, tagging, panel, timeline } = factoryLayout(id); return JSON.stringify({ media, inspector, tools, tagging, panel, timeline }); });
    expect(new Set(shapes).size).toBe(WORKSPACE_IDS.length);
    for (const id of WORKSPACE_IDS) expect(factoryLayout(id).timeline).toBe(true);
  });
  it("each workspace keeps its own saved layout across a restart", () => {
    const state = defaultWorkspace();
    state.active = "annotation";
    state.layouts.annotation = { ...state.layouts.annotation, inspectorWidth: 412, media: true, panel: "export", focus: true };
    state.layouts.analysis = { ...state.layouts.analysis, timelineHeight: 333 };
    const back = restoreWorkspace(serializeWorkspace(state));
    expect(back.active).toBe("annotation");
    expect(back.layouts.annotation).toMatchObject({ inspectorWidth: 412, media: true, panel: "export", focus: false });
    expect(back.layouts.analysis.timelineHeight).toBe(333);
    expect(back.layouts.tactical).toEqual(factoryLayout("tactical"));
  });
  it("a layout saved before Phase 4 becomes the Video Analysis workspace unchanged", () => {
    const old = JSON.stringify({ media: false, inspector: true, timeline: true, tools: true, tagging: false, mediaWidth: 300, inspectorWidth: 350, timelineHeight: 275 });
    const back = restoreWorkspace(old);
    expect(back.active).toBe("analysis");
    expect(back.layouts.analysis).toMatchObject({ media: false, inspector: true, tools: true, tagging: false, mediaWidth: 300, inspectorWidth: 350, timelineHeight: 275 });
    expect(back.layouts.performance).toEqual(factoryLayout("performance"));
  });
  it("a damaged or foreign file falls back to defaults and clamps sizes", () => {
    expect(restoreWorkspace("{not json")).toEqual(defaultWorkspace());
    expect(restoreWorkspace(null)).toEqual(defaultWorkspace());
    const back = restoreWorkspace(JSON.stringify({ version: 2, active: "nope", layouts: { analysis: { mediaWidth: 9000, panel: "bogus", timelineHeight: "x" } } }));
    expect(back.active).toBe("analysis");
    expect(back.layouts.analysis).toMatchObject({ mediaWidth: 480, panel: "inspector", timelineHeight: 240 });
  });
});

describe("phase 4 shortcut catalogue", () => {
  const catalogue = shortcutCatalogue();
  it("lists every drawing tool with its own key", () => {
    for (const tool of TOOLS) expect(catalogue.find((entry) => entry.id === `tool-${tool.id}`)?.combos).toEqual([tool.key]);
  });
  it("has no key claimed by two actions", () => {
    expect(shortcutConflicts(catalogue)).toEqual([]);
  });
  it("reports an event button that takes a key from a tool or the player", () => {
    const conflicts = shortcutConflicts(catalogue, [{ label: "Press", hotkey: "a" }, { label: "Shot", hotkey: "7" }, { label: "None", hotkey: "" }]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ combo: "a" });
    expect(conflicts[0]!.labels).toContain("Event button “Press”");
  });
  it("normalizes key events", () => {
    const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => comboOf({ key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
    expect(key(" ")).toBe("space");
    expect(key("F", { shiftKey: true })).toBe("shift+f");
    expect(key("?", { shiftKey: true })).toBe("?");
    expect(key("1", { ctrlKey: true })).toBe("ctrl+1");
    expect(key("s", { metaKey: true })).toBe("ctrl+s");
    expect(key("ArrowLeft", { shiftKey: true })).toBe("shift+arrowleft");
  });
  it("single keys never run while typing or inside a dialog", () => {
    const el = (tagName: string, inDialog = false, editable = false) => ({ tagName, isContentEditable: editable, closest: () => (inDialog ? {} : null) }) as unknown as EventTarget;
    for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) expect(isTypingTarget(el(tag))).toBe(true);
    expect(isTypingTarget(el("DIV", false, true))).toBe(true);
    expect(isTypingTarget(el("BUTTON", true))).toBe(true);
    expect(isTypingTarget(el("BUTTON"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("phase 4 media status", () => {
  const job = (patch: Partial<ProxyJob>): ProxyJob => ({ id: "j", mediaKey: "m", originalPath: "/m.mp4", name: "m", cacheBase: "/c", settings: {} as ProxyJob["settings"], state: "Completed", progress: 1, error: null, createdAt: "2026-01-01", completedAt: null, output: { path: "/c/p.mp4" } as ProxyJob["output"], validity: "valid", ...patch });
  it("a missing original outranks any proxy state", () => {
    expect(mediaStatus([job({})], "m", true)).toMatchObject({ status: "missing", label: "File missing" });
  });
  it("describes the proxy of one video only", () => {
    expect(mediaStatus([], "m", false).status).toBe("none");
    expect(mediaStatus([job({ mediaKey: "other" })], "m", false).status).toBe("none");
    expect(mediaStatus([job({})], "m", false).status).toBe("ready");
    expect(mediaStatus([job({ validity: "outdated" })], "m", false).status).toBe("outdated");
    expect(mediaStatus([job({ validity: "unknown" })], "m", false).status).toBe("unchecked");
    expect(mediaStatus([job({ validity: "missing" })], "m", false)).toMatchObject({ status: "unusable", label: "Proxy file missing" });
    expect(mediaStatus([job({ state: "Failed", output: null })], "m", false).status).toBe("failed");
  });
  it("a running job shows its progress, and a failed retry keeps the earlier usable proxy", () => {
    expect(mediaStatus([job({}), job({ id: "k", state: "Processing", progress: 0.43, output: null })], "m", false)).toMatchObject({ status: "processing", label: "Proxy 43%", progress: 0.43 });
    expect(mediaStatus([job({}), job({ id: "k", state: "Failed", output: null })], "m", false).status).toBe("ready");
  });
  it("filters group the states an analyst acts on", () => {
    for (const status of ["missing", "outdated", "unusable", "failed"] as const) expect(matchesMediaFilter(status, "attention")).toBe(true);
    for (const status of ["ready", "none", "processing", "unchecked"] as const) expect(matchesMediaFilter(status, "attention")).toBe(false);
    expect(matchesMediaFilter("ready", "ready")).toBe(true);
    expect(matchesMediaFilter("none", "none")).toBe(true);
    expect(matchesMediaFilter("queued", "all")).toBe(true);
  });
});
