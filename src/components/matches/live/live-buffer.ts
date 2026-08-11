// Offline-safe buffer for live events. Queues in localStorage with a stable
// client_event_id so replay after reconnect can never duplicate or lose events.

import type { LiveEventInput } from "@/lib/matches/live-analysis.functions";

const KEY = "shabana_live_event_buffer_v1";

type Queued = { input: LiveEventInput; attempts: number; queuedAt: number };

function read(): Queued[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Queued[]) : [];
  } catch {
    return [];
  }
}

function write(rows: Queued[]) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    /* storage full — nothing better we can do */
  }
}

export function bufferSize(matchId: string): number {
  return read().filter((r) => r.input.matchId === matchId).length;
}

export function enqueue(input: LiveEventInput) {
  const rows = read();
  if (rows.some((r) => r.input.clientEventId === input.clientEventId)) return;
  rows.push({ input, attempts: 0, queuedAt: Date.now() });
  write(rows);
}

export function dequeue(clientEventId: string) {
  write(read().filter((r) => r.input.clientEventId !== clientEventId));
}

export function newClientEventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `live-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Sends a live event with retry + exponential backoff. Failures stay in the
 * buffer so `flushBuffer` can replay them on reconnect.
 */
export async function sendWithRetry(
  send: (input: LiveEventInput) => Promise<unknown>,
  input: LiveEventInput,
  maxAttempts = 3,
): Promise<boolean> {
  enqueue(input);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      await send(input);
      dequeue(input.clientEventId);
      return true;
    } catch {
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      }
    }
  }
  return false;
}

/** Replays every buffered event for a match. Returns how many were persisted. */
export async function flushBuffer(
  matchId: string,
  send: (input: LiveEventInput) => Promise<unknown>,
): Promise<number> {
  const rows = read().filter((r) => r.input.matchId === matchId);
  let sent = 0;
  for (const row of rows) {
    try {
      await send(row.input);
      dequeue(row.input.clientEventId);
      sent += 1;
    } catch {
      break; // still offline — keep the rest queued in order
    }
  }
  return sent;
}
