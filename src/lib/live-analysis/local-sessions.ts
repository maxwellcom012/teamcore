// Device-local Live Analysis sessions. Lets an analyst create a session and
// tag a full match with no internet at all; everything is stored in
// localStorage and pushed to the cloud (idempotently) once a connection exists.

import type {
  LiveEventInput,
  LiveSequenceInput,
  LiveSession,
  LiveSetup,
  LiveTiming,
} from "./live-analysis.functions";
import type {
  LiveEventRow,
  LivePeriod,
  LiveSequenceRow,
  LiveSessionStatus,
  LiveSetupPosition,
  LiveTimingAction,
} from "./taxonomy";

import { moveBookmarks } from "./bookmarks";

const KEY = "shabana_live_local_sessions_v1";
export const LOCAL_PREFIX = "local-";

export type LocalSession = {
  id: string;
  serverId: string | null;
  session: LiveSession;
  setup: LiveSetup | null;
  setupSynced: boolean;
  timings: (LiveTiming & { nextPeriod: LivePeriod; synced: boolean })[];
  events: (LiveEventInput & { synced: boolean; createdAt: string })[];
  sequences: (LiveSequenceInput & { synced: boolean; createdAt: string })[];
};

export function isLocalSessionId(id: string): boolean {
  return id.startsWith(LOCAL_PREFIX);
}

function readAll(): LocalSession[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LocalSession[]) : [];
  } catch {
    return [];
  }
}

function writeAll(rows: LocalSession[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(rows));
}

function update(id: string, fn: (s: LocalSession) => void): LocalSession {
  const all = readAll();
  const s = all.find((r) => r.id === id);
  if (!s) throw new Error("This device session no longer exists");
  fn(s);
  s.session.updated_at = new Date().toISOString();
  writeAll(all);
  return s;
}

function uuid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function listLocalSessions(): LocalSession[] {
  return readAll();
}

export function getLocalSession(id: string): LocalSession | null {
  return readAll().find((r) => r.id === id) ?? null;
}

export function pendingCount(s: LocalSession): number {
  return (
    (s.serverId ? 0 : 1) +
    (s.setup && !s.setupSynced ? 1 : 0) +
    s.timings.filter((t) => !t.synced).length +
    s.events.filter((e) => !e.synced).length +
    s.sequences.filter((q) => !q.synced).length
  );
}

export function createLocalSession(input: {
  opponent: string;
  sessionDate: string;
  competition: string | null;
}): LocalSession {
  const now = new Date().toISOString();
  const id = `${LOCAL_PREFIX}${uuid()}`;
  const s: LocalSession = {
    id,
    serverId: null,
    session: {
      id,
      title: null,
      session_date: input.sessionDate,
      opponent: input.opponent.trim(),
      competition: input.competition,
      context: null,
      duration_minutes: null,
      playing_style: null,
      status: "setup",
      current_period: "pre_match",
      notes: null,
      created_at: now,
      updated_at: now,
    },
    setup: null,
    setupSynced: false,
    timings: [],
    events: [],
    sequences: [],
  };
  writeAll([s, ...readAll()]);
  return s;
}

export function deleteLocalSession(id: string) {
  writeAll(readAll().filter((r) => r.id !== id));
}

export function saveLocalSetup(
  id: string,
  v: { formation: string; tacticalApproach: string; playingStyle: string; positions: LiveSetupPosition[] },
) {
  update(id, (s) => {
    s.setup = {
      formation: v.formation,
      tactical_approach: v.tacticalApproach,
      positions: v.positions,
      changes: s.setup?.changes ?? [],
    };
    s.setupSynced = false;
    s.session.playing_style = v.playingStyle;
  });
}

export function saveLocalTiming(
  id: string,
  v: { period: LivePeriod; action: LiveTimingAction; clockMs: number; nextPeriod: LivePeriod },
) {
  update(id, (s) => {
    const has = (p: LivePeriod, a: LiveTimingAction) =>
      s.timings.some((t) => t.period === p && t.action === a);
    if (v.action === "start" && has(v.period, "start")) throw new Error("This period has already been started");
    if (v.action === "end" && !has(v.period, "start")) throw new Error("Cannot end a period that has not started");
    if (v.action === "end" && has(v.period, "end")) throw new Error("This period has already ended");
    s.timings.push({
      id: uuid(),
      period: v.period,
      action: v.action,
      clock_ms: Math.round(v.clockMs),
      occurred_at: new Date().toISOString(),
      nextPeriod: v.nextPeriod,
      synced: false,
    });
    const status: LiveSessionStatus =
      v.nextPeriod === "half_time" ? "half_time" : v.nextPeriod === "full_time" ? "completed" : "live";
    s.session.current_period = v.nextPeriod;
    s.session.status = status;
  });
}

export function addLocalEvent(id: string, input: LiveEventInput) {
  update(id, (s) => {
    if (s.events.some((e) => e.clientEventId === input.clientEventId)) return;
    s.events.push({ ...input, synced: false, createdAt: new Date().toISOString() });
  });
}

export function addLocalSequence(id: string, input: LiveSequenceInput) {
  update(id, (s) => {
    if (s.sequences.some((q) => q.clientEventId === input.clientEventId)) return;
    s.sequences.push({ ...input, synced: false, createdAt: new Date().toISOString() });
  });
}

export function deleteLocalItem(id: string, clientEventId: string) {
  update(id, (s) => {
    s.events = s.events.filter((e) => e.clientEventId !== clientEventId);
    s.sequences = s.sequences.filter((q) => q.clientEventId !== clientEventId);
  });
}

/** Same shape as the server getLiveSession payload, so the workspace is source-agnostic. */
export function localSessionPayload(id: string) {
  const s = getLocalSession(id);
  if (!s) throw new Error("This device session no longer exists");
  const events: LiveEventRow[] = s.events
    .map((e) => ({
      id: e.clientEventId,
      session_id: id,
      phase: e.phase,
      event_type: e.eventType,
      outcome: e.outcome,
      channel: e.channel,
      period: e.period,
      clock_ms: e.clockMs,
      minute: e.minute,
      second: e.second,
      x: e.x,
      y: e.y,
      player_id: e.playerId,
      opponent_player_name: e.opponentPlayerName ?? null,
      linked_event_id: null,
      note: e.note ?? null,
      client_event_id: e.clientEventId,
      created_at: e.createdAt,
    }))
    .sort((a, b) => a.minute * 60 + a.second - (b.minute * 60 + b.second));
  const sequences: LiveSequenceRow[] = s.sequences.map((q) => ({
    id: q.clientEventId,
    session_id: id,
    phase: "offensive",
    event_type: q.eventType,
    outcome: q.outcome,
    channel: q.channel,
    period: q.period,
    clock_ms: q.clockMs,
    minute: q.minute,
    second: q.second,
    note: q.note ?? null,
    client_event_id: q.clientEventId,
    created_at: q.createdAt,
    steps: q.steps.map((st, i) => ({
      sequence_index: i,
      player_id: st.playerId,
      position_code: st.positionCode,
      receiver_player_id: st.receiverPlayerId ?? null,
      receiver_position_code: st.receiverPositionCode ?? null,
      clock_ms: st.clockMs,
      x: st.x,
      y: st.y,
      x_end: st.xEnd ?? null,
      y_end: st.yEnd ?? null,
      channel: st.channel,
    })),
  }));
  return {
    session: s.session,
    setup: s.setup,
    timings: s.timings.map(({ id: tid, period, action, occurred_at, clock_ms }) => ({
      id: tid,
      period,
      action,
      occurred_at,
      clock_ms,
    })),
    events,
    sequences,
  };
}

export type SyncApi = {
  createSession: (v: { opponent: string; sessionDate: string; competition: string | null }) => Promise<{ id: string }>;
  saveSetup: (v: {
    sessionId: string;
    formation: string | null;
    tacticalApproach: string | null;
    playingStyle: string | null;
    positions: LiveSetupPosition[];
  }) => Promise<unknown>;
  saveTiming: (v: {
    sessionId: string;
    period: LivePeriod;
    action: LiveTimingAction;
    clockMs: number;
    nextPeriod: LivePeriod;
  }) => Promise<unknown>;
  sendEvent: (v: LiveEventInput) => Promise<unknown>;
  sendSequence: (v: LiveSequenceInput) => Promise<unknown>;
};

/**
 * Pushes one device session to the cloud step by step. Every step is marked
 * as synced before the next, and events/sequences are idempotent on
 * clientEventId, so an interrupted sync can be resumed safely.
 * Returns the server session id once everything is uploaded, else null.
 */
export async function syncLocalSession(id: string, api: SyncApi): Promise<string | null> {
  let s = getLocalSession(id);
  if (!s) return null;
  if (!s.serverId) {
    const created = await api.createSession({
      opponent: s.session.opponent,
      sessionDate: s.session.session_date,
      competition: s.session.competition,
    });
    s = update(id, (x) => {
      x.serverId = created.id;
    });
  }
  const serverId = s.serverId!;
  if (s.setup && !s.setupSynced) {
    await api.saveSetup({
      sessionId: serverId,
      formation: s.setup.formation,
      tacticalApproach: s.setup.tactical_approach,
      playingStyle: s.session.playing_style,
      positions: s.setup.positions,
    });
    s = update(id, (x) => {
      x.setupSynced = true;
    });
  }
  for (const t of s.timings.filter((x) => !x.synced)) {
    await api.saveTiming({
      sessionId: serverId,
      period: t.period,
      action: t.action,
      clockMs: t.clock_ms,
      nextPeriod: t.nextPeriod,
    });
    update(id, (x) => {
      const row = x.timings.find((r) => r.id === t.id);
      if (row) row.synced = true;
    });
  }
  for (const e of getLocalSession(id)!.events.filter((x) => !x.synced)) {
    const { synced: _s, createdAt: _c, ...input } = e;
    await api.sendEvent({ ...input, sessionId: serverId });
    update(id, (x) => {
      const row = x.events.find((r) => r.clientEventId === e.clientEventId);
      if (row) row.synced = true;
    });
  }
  for (const q of getLocalSession(id)!.sequences.filter((x) => !x.synced)) {
    const { synced: _s, createdAt: _c, ...input } = q;
    await api.sendSequence({ ...input, sessionId: serverId });
    update(id, (x) => {
      const row = x.sequences.find((r) => r.clientEventId === q.clientEventId);
      if (row) row.synced = true;
    });
  }
  const final = getLocalSession(id);
  if (final && pendingCount(final) === 0) {
    // Carry the running clock over to the cloud session id.
    try {
      const clock = localStorage.getItem(`shabana_live_clock_v2:${id}`);
      if (clock) localStorage.setItem(`shabana_live_clock_v2:${serverId}`, clock);
      moveBookmarks(id, serverId);
    } catch {
      /* ignore */
    }
    deleteLocalSession(id);
    return serverId;
  }
  return null;
}
