import { describe, expect, it } from "vitest";
import { createLocalProjects } from "../core/projects/local-projects";
import { memoryKeyValueStore } from "../services/video/media-index";
import { emptyScene } from "../editor/document";
import { loadScene, loadWorkspaceScene, sceneFile, sceneSaveMode } from "../editor/scene-persistence";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import { createLogger } from "../core/logger";

const logger = createLogger({ scope: "test", level: "error", sinks: [] });
const source = { path: "C:/matches/byron.mp4", name: "byron.mp4", sourceUrl: "asset://byron", sizeBytes: 1024, modifiedAt: 1234 };
const key = `${source.path}::1024::1234`;
const scene = { ...emptyScene(key), pauses: [{ id: "pause", frame: 100, seconds: 3 }], annotations: ["ring", "text", "ellipse", "spotlight"].map((tool, index) => createAnnotation(tool as "ring" | "text" | "ellipse" | "spotlight", [{ x: .2, y: .2 }, { x: .4, y: .4 }], { style: DEFAULT_STYLE, frame: 100, count: index })!) };

describe("independent named local projects", () => {
  it("migrates existing drawings and pause blocks without deleting the old workspace", async () => {
    const kv = memoryKeyValueStore(); await kv.write(sceneFile(key), JSON.stringify(scene));
    const projects = createLocalProjects(kv, "u"); const p = await projects.load();
    expect(await loadScene(projects.scoped(p.id), key, logger)).toEqual(scene);
    await projects.scoped(p.id).write("workspace/session-u.json", JSON.stringify({ source, scene }));
    const restored = createLocalProjects(kv, "u"); const reopened = await restored.load();
    expect(await loadScene(restored.scoped(reopened.id), key, logger)).toEqual(scene);
    expect(kv.data.get(sceneFile(key))).toBe(JSON.stringify(scene));
  });
  it("reopens every visualization, text, ring, highlight and freeze frame with the same project", async () => {
    const kv = memoryKeyValueStore(); const projects = createLocalProjects(kv, "u"); await projects.load();
    const p = await projects.create("Byron match analysis");
    await projects.scoped(p.id).write(sceneFile(key), JSON.stringify(scene));
    await projects.scoped(p.id).write("workspace/session-u.json", JSON.stringify({ source, scene }));
    const fresh = createLocalProjects(kv, "u"); const active = await fresh.load();
    expect(active.name).toBe("Byron match analysis");
    expect(await loadScene(fresh.scoped(active.id), key, logger)).toEqual(scene);
  });
  it("keeps two projects using the same video independent", async () => {
    const kv = memoryKeyValueStore(); const projects = createLocalProjects(kv, "u"); await projects.load();
    const first = await projects.create("First analysis"); await projects.scoped(first.id).write(sceneFile(key), JSON.stringify(scene));
    const second = await projects.create("Second analysis");
    expect(await projects.scoped(second.id).read(sceneFile(key))).toBeNull();
    await projects.scoped(second.id).write(sceneFile(key), JSON.stringify({ ...scene, annotations: [], pauses: [] }));
    await projects.open(first.id);
    expect(await loadScene(projects.scoped(first.id), key, logger)).toEqual(scene);
    expect(await loadScene(projects.scoped(second.id), key, logger)).toMatchObject({ annotations: [], pauses: [] });
  });
  it("Save As copies the complete project once, then changes cannot affect its original", async () => {
    const kv = memoryKeyValueStore(); const projects = createLocalProjects(kv, "u"); const first = await projects.load();
    await projects.scoped(first.id).write(sceneFile(key), JSON.stringify(scene));
    const copy = await projects.create("Separate copy", first.id);
    await projects.scoped(copy.id).write(sceneFile(key), JSON.stringify({ ...scene, pauses: [] }));
    expect((await loadScene(projects.scoped(first.id), key, logger)).pauses).toHaveLength(1);
    expect((await loadScene(projects.scoped(copy.id), key, logger)).pauses).toHaveLength(0);
  });
  it("rejects duplicate and blank project names", async () => {
    const projects = createLocalProjects(memoryKeyValueStore(), "u"); await projects.load(); await projects.create("Match A");
    await expect(projects.create(" match a ")).rejects.toThrow("already uses");
    await expect(projects.create(" ")).rejects.toThrow("project name");
  });
  it("serializes concurrent scene/session writes without losing either", async () => {
    const kv = memoryKeyValueStore(); const projects = createLocalProjects(kv, "u"); const p = await projects.load();
    await Promise.all([projects.scoped(p.id).write(sceneFile(key), JSON.stringify(scene)), projects.scoped(p.id).write("workspace/session-u.json", JSON.stringify({ source, scene }))]);
    const fresh = createLocalProjects(kv, "u"); const restored = await fresh.load();
    expect(restored.values[sceneFile(key)]).toBe(JSON.stringify(scene));
    expect(restored.values["workspace/session-u.json"]).toContain('"pause"');
  });
  it("uses the last-valid document if its primary file is damaged", async () => {
    const kv = memoryKeyValueStore(); const projects = createLocalProjects(kv, "u"); const p = await projects.load();
    await projects.scoped(p.id).write(sceneFile(key), JSON.stringify(scene));
    await projects.scoped(p.id).write("workspace/session-u.json", JSON.stringify({ source, scene }));
    kv.data.set(`projects/u/${p.id}.json`, "broken");
    const fresh = createLocalProjects(kv, "u"); const restored = await fresh.load();
    expect(await loadScene(fresh.scoped(restored.id), key, logger)).toEqual(scene);
  });
  it("reports a failed save and retains the preceding complete project", async () => {
    const kv = memoryKeyValueStore(); let fail = false;
    const projects = createLocalProjects({ read: kv.read, write: async (name, value) => { if (fail && name.endsWith("legacy.json")) throw new Error("disk full"); await kv.write(name, value); } }, "u");
    const p = await projects.load(); await projects.scoped(p.id).write(sceneFile(key), JSON.stringify(scene)); fail = true;
    await expect(projects.scoped(p.id).write(sceneFile(key), "empty")).rejects.toThrow("disk full");
    expect(await loadScene(projects.scoped(p.id), key, logger)).toEqual(scene);
  });
  it("does not turn an unreadable scene into an empty successful save", async () => {
    const kv = memoryKeyValueStore(); await kv.write(sceneFile(key), "damaged");
    await expect(loadScene(kv, key, logger)).rejects.toThrow();
    expect(kv.data.get(sceneFile(key))).toBe("damaged");
  });
  it("recovers a saved source-scene pair but never attaches it to different footage", async () => {
    const kv = memoryKeyValueStore(); await kv.write("workspace/session-u.json", JSON.stringify({ source, scene }));
    expect(await loadWorkspaceScene(kv, key, source, "u", logger)).toEqual(scene);
    expect((await loadWorkspaceScene(kv, "new", { ...source, modifiedAt: 9999 }, "u", logger)).annotations).toEqual([]);
  });
});


describe("complete-save readiness and failed-read escape", () => {
  it("waits for a ready source's pending scene instead of saving empty drawings", () => {
    expect(sceneSaveMode("ready", false, false, false)).toBe("wait");
  });
  it("preserves unreadable drawings but allows saving other work and switching/closing", () => {
    expect(sceneSaveMode("ready", false, true, false)).toBe("preserve");
    expect(sceneSaveMode("error", false, false, false)).toBe("preserve");
  });
  it("writes only a loaded scene belonging to the open source", () => {
    expect(sceneSaveMode("ready", true, false, true)).toBe("write");
    expect(sceneSaveMode("ready", true, false, false)).toBe("wait");
  });
});
