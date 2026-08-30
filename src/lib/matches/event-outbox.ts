// Offline outbox for tagged events.
//
// Tagging is live work: a dropped connection must never lose a tag. Every event
// that fails to reach the server after its retries is stored locally with its
// ALREADY-FROZEN timestamps (period, minute, second, clock_ms, video_start_ms),
// so flushing later writes the exact moment the analyst tagged — not the moment
// the network came back.

export interface OutboxEntry {
  /** Local id, used for de-duplication and UI counting. */
  localId: string;
  matchId: string;
  queuedAt: number;
  attempts: number;
  payload: Record<string, unknown>;
}

const KEY_PREFIX = "SHABANA_FC_TAG_OUTBOX_";
const MAX_ENTRIES = 300;

function keyFor(matchId: string) {
  return `${KEY_PREFIX}${matchId}`;
}

/** Memory mirror so the queue also works where localStorage is unavailable. */
const memory = new Map<string, OutboxEntry[]>();

export function readOutbox(matchId: string): OutboxEntry[] {
  const key = keyFor(matchId);
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as OutboxEntry[];
      }
    } catch {
      /* fall through to the memory mirror */
    }
  }
  return memory.get(key) ?? [];
}

function writeOutbox(matchId: string, entries: OutboxEntry[]) {
  const key = keyFor(matchId);
  const trimmed = entries.slice(-MAX_ENTRIES);
  memory.set(key, trimmed);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    /* storage full / private mode — memory mirror still holds the queue */
  }
}

export function enqueueEvent(matchId: string, payload: Record<string, unknown>): OutboxEntry {
  const entry: OutboxEntry = {
    localId:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    matchId,
    queuedAt: Date.now(),
    attempts: 0,
    payload,
  };
  writeOutbox(matchId, [...readOutbox(matchId), entry]);
  return entry;
}

export function removeFromOutbox(matchId: string, localId: string) {
  writeOutbox(
    matchId,
    readOutbox(matchId).filter((e) => e.localId !== localId),
  );
}

export function bumpAttempts(matchId: string, localId: string) {
  writeOutbox(
    matchId,
    readOutbox(matchId).map((e) => (e.localId === localId ? { ...e, attempts: e.attempts + 1 } : e)),
  );
}

export function clearOutbox(matchId: string) {
  memory.delete(keyFor(matchId));
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(keyFor(matchId));
  } catch {
    /* noop */
  }
}

/**
 * Send every queued tag in order. `send` is the normal create-event call, so
 * queued tags go through exactly the same server path as live ones.
 */
export async function flushOutbox(
  matchId: string,
  send: (payload: Record<string, unknown>) => Promise<unknown>,
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const entry of readOutbox(matchId)) {
    try {
      await send(entry.payload);
      removeFromOutbox(matchId, entry.localId);
      sent += 1;
    } catch {
      bumpAttempts(matchId, entry.localId);
      failed += 1;
      break; // still offline — keep the rest queued and stop hammering
    }
  }
  return { sent, failed };
}
