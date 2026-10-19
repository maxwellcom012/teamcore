import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalSession, saveLocalTiming, addLocalEvent, localSessionPayload, listLocalSessions, syncLocalSession, getLocalSession, type SyncApi } from "@/lib/live-analysis/local-sessions";
import { buildWindowReport } from "@/lib/live-analysis/window-report";
import type { LiveEventInput } from "@/lib/live-analysis/live-analysis.functions";

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
describe("offline live analysis", () => {
  it("persists a session and duplicate-safe tags, resumes failed upload and reads identical report counts", async () => {
    const s = createLocalSession({ opponent: "Offline verification", sessionDate: "2026-10-19", competition: null });
    saveLocalTiming(s.id, { period: "first_half", action: "start", clockMs: 0, nextPeriod: "first_half" });
    const event: LiveEventInput = { sessionId: s.id, clientEventId: "event-1", phase: "offensive", eventType: "build_up", outcome: "lost_possession", channel: "central", period: "first_half", clockMs: 300_000, minute: 5, second: 0, x: 20, y: 50, playerId: null };
    addLocalEvent(s.id, event); addLocalEvent(s.id, event);
    expect(listLocalSessions()[0].events).toHaveLength(1);
    const payload = localSessionPayload(s.id);
    expect(buildWindowReport(payload.events, [], "first_half", () => "").losses.byThird[0].n).toBe(1);
    const api: SyncApi = { createSession: vi.fn().mockResolvedValue({ id: "server-id" }), saveSetup: vi.fn(), saveTiming: vi.fn().mockResolvedValue({}), sendEvent: vi.fn().mockRejectedValueOnce(new Error("offline again")).mockResolvedValue({}), sendSequence: vi.fn() };
    await expect(syncLocalSession(s.id, api)).rejects.toThrow("offline again");
    expect(getLocalSession(s.id)?.events).toHaveLength(1);
    expect(await syncLocalSession(s.id, api)).toBe("server-id");
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.saveTiming).toHaveBeenCalledTimes(1);
    expect(api.sendEvent).toHaveBeenLastCalledWith({ ...event, sessionId: "server-id" });
    expect(getLocalSession(s.id)).toBeNull();
  });
});