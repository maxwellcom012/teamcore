import { openDB, type DBSchema, type IDBPDatabase } from "idb";

/**
 * Offline database for attendance module.
 * All stores are keyed by client-side identifiers so records created offline
 * can be authored, viewed and edited before they are synced to the server.
 *
 * Sync flow: UI mutations go through `attendance-outbox.ts` which writes
 * to these stores AND appends an operation to `outbox`. The `sync-engine`
 * drains the outbox whenever the browser is online.
 */

export type LocalSessionType = "training" | "match";
export type LocalAttendanceStatus =
  | "present"
  | "absent"
  | "late"
  | "excused"
  | "injured";

export type LocalAttendanceSession = {
  /** Server id once synced, otherwise a `local-<uuid>` placeholder. */
  id: string;
  /** Stable client op id used to correlate the create call. */
  local_key: string;
  title: string;
  session_type: LocalSessionType;
  session_date: string;
  duration_minutes: number | null;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** true while this row exists only on the client. */
  is_local: boolean;
  /** true when a mutation is queued for this session. */
  is_pending: boolean;
  /** true when the last sync attempt failed. */
  is_failed?: boolean;
  records_count: number;
};

export type LocalAttendanceRecord = {
  key: string; // `${session_id}::${player_id}`
  session_id: string; // may be a local id
  player_id: string;
  status: LocalAttendanceStatus;
  notes: string | null;
  injury_id: string | null;
  injury_notes: string | null;
  marked_at: string;
};

export type LocalPlayer = {
  id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  photo_path: string | null;
  current_availability: string | null;
  cached_at: string;
};

export type OutboxOpKind =
  | "create_session"
  | "update_session"
  | "archive_session"
  | "bulk_mark";

export type OutboxOp = {
  op_id: string;
  kind: OutboxOpKind;
  /** Session id (server or local). */
  session_id: string;
  payload: unknown;
  created_at: string;
  attempts: number;
  last_error: string | null;
  /** When true, the engine skips this op (locked while running). */
  in_flight: boolean;
};

interface AttendanceOfflineDB extends DBSchema {
  sessions: {
    key: string;
    value: LocalAttendanceSession;
    indexes: { by_date: string };
  };
  records: {
    key: string;
    value: LocalAttendanceRecord;
    indexes: { by_session: string };
  };
  players: {
    key: string;
    value: LocalPlayer;
  };
  outbox: {
    key: string;
    value: OutboxOp;
    indexes: { by_created: string; by_session: string };
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
}

const DB_NAME = "shabana_fc_offline";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<AttendanceOfflineDB>> | null = null;

export function getOfflineDB() {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available in this environment");
  }
  if (!dbPromise) {
    dbPromise = openDB<AttendanceOfflineDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("sessions")) {
          const s = db.createObjectStore("sessions", { keyPath: "id" });
          s.createIndex("by_date", "session_date");
        }
        if (!db.objectStoreNames.contains("records")) {
          const r = db.createObjectStore("records", { keyPath: "key" });
          r.createIndex("by_session", "session_id");
        }
        if (!db.objectStoreNames.contains("players")) {
          db.createObjectStore("players", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("outbox")) {
          const o = db.createObjectStore("outbox", { keyPath: "op_id" });
          o.createIndex("by_created", "created_at");
          o.createIndex("by_session", "session_id");
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

export function newLocalId(prefix = "local") {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${rand}`;
}

export function isLocalId(id: string) {
  return id.startsWith("local-");
}
