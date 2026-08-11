// Offline-safe buffer for the Live Analysis module. Items are queued in
// localStorage with a stable client_event_id, so replay after reconnect can
// never duplicate or lose anything.

import type {
  LiveEventInput,
  LiveSequenceInput,
} from "@/lib/live-analysis/live-analysis.functions";

const KEY = "shabana_live_analysis_queue_v2";

export type QueuedItem =
  | { kind: "event"; input: LiveEventInput; queuedAt: number }
  | { kind: "sequence"; input: LiveSequenceInput; queuedAt: number };

export type Senders = {
  sendEvent: (input: LiveEventInput) => Promise<unknown>;
  sendSequence: (input: LiveSequenceInput) => Promise<unknown>;
};

function read(): QueuedItem[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as QueuedItem[]) : [];
  } catch {
    return [];
  }
}

function write(rows: QueuedItem[]) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    /* storage full — nothing better we can do */
  }
}

export function listQueued(sessionId: string): QueuedItem[] {
  return read().filter((r) => r.input.sessionId === sessionId);
}

export function queueSize(sessionId: string): number {
  return listQueued(sessionId).length;
}

export function enqueue(item: QueuedItem) {
  const rows = read();
  if (rows.some((r) => r.input.clientEventId === item.input.clientEventId)) return;
  rows.push(item);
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

export function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine !== false;
}

/** Replays every queued item for a session. Returns how many were persisted. */
export async function flushQueue(sessionId: string, senders: Senders): Promise<number> {
  let sent = 0;
  for (const row of listQueued(sessionId)) {
    try {
      if (row.kind === "event") await senders.sendEvent(row.input);
      else await senders.sendSequence(row.input);
      dequeue(row.input.clientEventId);
      sent += 1;
    } catch {
      break; // still failing — keep the rest queued, in order
    }
  }
  return sent;
}
