import {
  getOfflineDB,
  isLocalId,
  newLocalId,
  type LocalAttendanceRecord,
  type LocalAttendanceSession,
  type LocalAttendanceStatus,
  type LocalPlayer,
  type LocalSessionType,
  type OutboxOp,
} from "./db";

/* ----------------------------- Utilities ----------------------------- */

function nowIso() {
  return new Date().toISOString();
}

function recordKey(sessionId: string, playerId: string) {
  return `${sessionId}::${playerId}`;
}

export async function outboxCount(): Promise<number> {
  try {
    const db = await getOfflineDB();
    return db.count("outbox");
  } catch {
    return 0;
  }
}

export async function outboxFailedCount(): Promise<number> {
  try {
    const db = await getOfflineDB();
    const all = await db.getAll("outbox");
    return all.filter((o) => o.attempts >= 3 && o.last_error).length;
  } catch {
    return 0;
  }
}

export async function outboxAll(): Promise<OutboxOp[]> {
  const db = await getOfflineDB();
  return db.getAll("outbox");
}

/* --------------------------- Session queries -------------------------- */

export async function listLocalSessions(): Promise<LocalAttendanceSession[]> {
  const db = await getOfflineDB();
  const all = await db.getAll("sessions");
  return all
    .filter((s) => !s.deleted_at)
    .sort((a, b) => b.session_date.localeCompare(a.session_date));
}

/* ------------------- local id -> server id alias map ------------------ */
// Once a locally-created session syncs, its `local-…` id disappears from
// IndexedDB. Any screen still sitting on the old URL would break, so we keep
// a small persistent alias map to translate the old id to the real one.

const ALIAS_KEY = "SHABANA_FC_ATT_ID_ALIASES";

function readAliases(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(ALIAS_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function resolveSessionAlias(id: string): string {
  if (!isLocalId(id)) return id;
  return readAliases()[id] ?? id;
}

export function rememberSessionAlias(localId: string, serverId: string) {
  if (typeof window === "undefined" || localId === serverId) return;
  try {
    const map = readAliases();
    map[localId] = serverId;
    window.localStorage.setItem(ALIAS_KEY, JSON.stringify(map));
  } catch {
    /* storage full/private */
  }
}

export async function getLocalSession(id: string): Promise<LocalAttendanceSession | null> {
  const db = await getOfflineDB();
  const direct = await db.get("sessions", id);
  if (direct) return direct;
  const aliased = resolveSessionAlias(id);
  if (aliased !== id) return (await db.get("sessions", aliased)) ?? null;
  return null;
}

export async function putSessionCache(
  session: Omit<LocalAttendanceSession, "is_local" | "is_pending"> & {
    is_local?: boolean;
    is_pending?: boolean;
  },
): Promise<void> {
  const db = await getOfflineDB();
  const existing = await db.get("sessions", session.id);
  await db.put("sessions", {
    ...(existing ?? {}),
    ...session,
    is_local: session.is_local ?? existing?.is_local ?? false,
    is_pending: session.is_pending ?? existing?.is_pending ?? false,
  });
}

export async function removeLocalSession(id: string) {
  const db = await getOfflineDB();
  const tx = db.transaction(["sessions", "records"], "readwrite");
  await tx.objectStore("sessions").delete(id);
  const idx = tx.objectStore("records").index("by_session");
  let cursor = await idx.openCursor(IDBKeyRange.only(id));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

/* --------------------------- Records queries -------------------------- */

export async function listLocalRecords(sessionId: string): Promise<LocalAttendanceRecord[]> {
  const db = await getOfflineDB();
  return db.getAllFromIndex("records", "by_session", sessionId);
}

/* ---------------------------- Players cache --------------------------- */

export async function replacePlayersCache(players: LocalPlayer[]) {
  const db = await getOfflineDB();
  const tx = db.transaction("players", "readwrite");
  await tx.store.clear();
  for (const p of players) await tx.store.put(p);
  await tx.done;
}

export async function listCachedPlayers(): Promise<LocalPlayer[]> {
  const db = await getOfflineDB();
  const all = await db.getAll("players");
  return all.sort((a, b) => a.full_name.localeCompare(b.full_name));
}

/* ---------------------------- Outbox helpers -------------------------- */

async function enqueue(
  op: Omit<OutboxOp, "op_id" | "created_at" | "attempts" | "in_flight" | "last_error">,
) {
  const db = await getOfflineDB();
  const full: OutboxOp = {
    op_id: newLocalId("op"),
    created_at: nowIso(),
    attempts: 0,
    in_flight: false,
    last_error: null,
    ...op,
  };
  await db.put("outbox", full);
  return full.op_id;
}

/* ------------------------------ Mutations ---------------------------- */

export type CreateSessionInput = {
  title: string;
  session_type: LocalSessionType;
  session_date: string;
  duration_minutes: number | null;
  notes: string | null;
  createdBy: { id: string | null; name: string | null };
};

export async function enqueueCreateSession(input: CreateSessionInput) {
  const localId = newLocalId("local");
  const nowStr = nowIso();
  const session: LocalAttendanceSession = {
    id: localId,
    local_key: localId,
    title: input.title,
    session_type: input.session_type,
    session_date: input.session_date,
    duration_minutes: input.duration_minutes,
    notes: input.notes,
    created_by: input.createdBy.id,
    created_by_name: input.createdBy.name,
    created_at: nowStr,
    updated_at: nowStr,
    deleted_at: null,
    is_local: true,
    is_pending: true,
    records_count: 0,
  };
  const db = await getOfflineDB();
  await db.put("sessions", session);
  await enqueue({
    kind: "create_session",
    session_id: localId,
    payload: {
      title: input.title,
      session_type: input.session_type,
      session_date: input.session_date,
      duration_minutes: input.duration_minutes,
      notes: input.notes,
    },
  });
  return localId;
}

export async function enqueueUpdateSession(
  id: string,
  patch: {
    title: string;
    session_type: LocalSessionType;
    session_date: string;
    duration_minutes: number | null;
    notes: string | null;
  },
) {
  const db = await getOfflineDB();
  const existing = await db.get("sessions", id);
  if (existing) {
    await db.put("sessions", {
      ...existing,
      ...patch,
      updated_at: nowIso(),
      is_pending: true,
    });
  }
  await enqueue({ kind: "update_session", session_id: id, payload: patch });
}

export async function enqueueArchiveSession(id: string) {
  const db = await getOfflineDB();
  const existing = await db.get("sessions", id);
  if (existing) {
    await db.put("sessions", {
      ...existing,
      deleted_at: nowIso(),
      is_pending: true,
    });
  }
  await enqueue({ kind: "archive_session", session_id: id, payload: {} });
}

export type BulkMarkEntry = {
  player_id: string;
  status: LocalAttendanceStatus;
  notes: string | null;
};

export async function enqueueBulkMark(sessionId: string, entries: BulkMarkEntry[]) {
  const db = await getOfflineDB();
  const nowStr = nowIso();
  const tx = db.transaction(["records", "sessions"], "readwrite");
  for (const e of entries) {
    const rec: LocalAttendanceRecord = {
      key: recordKey(sessionId, e.player_id),
      session_id: sessionId,
      player_id: e.player_id,
      status: e.status,
      notes: e.notes,
      injury_id: null,
      injury_notes: null,
      marked_at: nowStr,
    };
    await tx.objectStore("records").put(rec);
  }
  const s = await tx.objectStore("sessions").get(sessionId);
  if (s) {
    await tx.objectStore("sessions").put({
      ...s,
      records_count: entries.length,
      is_pending: true,
    });
  }
  await tx.done;
  await enqueue({
    kind: "bulk_mark",
    session_id: sessionId,
    payload: { entries },
  });
}

/* --------------------- Post-sync id rewrite helpers ------------------- */

/**
 * Called after a create_session op succeeds. Rewrites the local session id
 * and every dependent outbox / record row from the temporary local id to the
 * real server id, so subsequent ops target the correct row.
 */
export async function rewriteLocalToServerId(localId: string, serverId: string) {
  if (localId === serverId) return;
  rememberSessionAlias(localId, serverId);
  const db = await getOfflineDB();
  const tx = db.transaction(["sessions", "records", "outbox"], "readwrite");

  const s = await tx.objectStore("sessions").get(localId);
  if (s) {
    await tx.objectStore("sessions").delete(localId);
    await tx.objectStore("sessions").put({
      ...s,
      id: serverId,
      is_local: false,
      is_pending: false,
    });
  }

  const recIdx = tx.objectStore("records").index("by_session");
  let rc = await recIdx.openCursor(IDBKeyRange.only(localId));
  while (rc) {
    const value = rc.value;
    await rc.delete();
    const key = `${serverId}::${value.player_id}`;
    await tx.objectStore("records").put({ ...value, key, session_id: serverId });
    rc = await rc.continue();
  }

  const outIdx = tx.objectStore("outbox").index("by_session");
  let oc = await outIdx.openCursor(IDBKeyRange.only(localId));
  while (oc) {
    const op = oc.value;
    if (op.kind !== "create_session") {
      await oc.update({ ...op, session_id: serverId });
    }
    oc = await oc.continue();
  }

  await tx.done;
}

export async function removeOutboxOp(opId: string) {
  const db = await getOfflineDB();
  await db.delete("outbox", opId);
}

export async function markOpFailed(opId: string, error: string) {
  const db = await getOfflineDB();
  const op = await db.get("outbox", opId);
  if (!op) return;
  await db.put("outbox", {
    ...op,
    attempts: op.attempts + 1,
    last_error: error,
    in_flight: false,
  });
}

export async function markOpInFlight(opId: string, value: boolean) {
  const db = await getOfflineDB();
  const op = await db.get("outbox", opId);
  if (!op) return;
  await db.put("outbox", { ...op, in_flight: value });
}

export async function clearSessionPendingFlag(id: string) {
  const db = await getOfflineDB();
  const s = await db.get("sessions", id);
  if (s) await db.put("sessions", { ...s, is_pending: false, is_failed: false });
}

export async function markSessionFailed(id: string, failed: boolean) {
  const db = await getOfflineDB();
  const s = await db.get("sessions", id);
  if (s) await db.put("sessions", { ...s, is_failed: failed });
}

export { isLocalId };
