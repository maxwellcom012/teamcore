import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  archiveAttendanceSession,
  bulkMarkAttendance,
  createAttendanceSession,
  updateAttendanceSession,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import {
  clearSessionPendingFlag,
  markOpFailed,
  markOpInFlight,
  markSessionFailed,
  outboxAll,
  removeOutboxOp,
  rewriteLocalToServerId,
} from "./attendance-outbox";
import type { OutboxOp } from "./db";

/**
 * Sync engine for the attendance offline outbox.
 *
 * Runs on:
 *  - startup (after first mount)
 *  - `online` events
 *  - periodic 30s tick while online
 *
 * Ordering: FIFO by op.created_at. Ops touching the same session run
 * strictly in order. Ops on different sessions may run concurrently but the
 * engine currently processes ops sequentially to keep semantics simple.
 */

const RETRY_DELAYS_MS = [0, 5_000, 15_000, 60_000, 300_000];

let running = false;
let started = false;
let intervalId: number | null = null;
let lastRunAt = 0;
let queryClient: QueryClient | null = null;

function scheduleQueryInvalidations() {
  if (!queryClient) return;
  queryClient.invalidateQueries({ queryKey: qk.attendance.all });
  queryClient.invalidateQueries({ queryKey: qk.sync.all });
}

async function runOp(op: OutboxOp): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await markOpInFlight(op.op_id, true);
    switch (op.kind) {
      case "create_session": {
        const payload = op.payload as {
          title: string;
          session_type: "training" | "match";
          session_date: string;
          duration_minutes: number | null;
          notes: string | null;
        };
        const res = await createAttendanceSession({ data: payload });
        await rewriteLocalToServerId(op.session_id, res.id);
        await clearSessionPendingFlag(res.id);
        break;
      }
      case "update_session": {
        const payload = op.payload as {
          title: string;
          session_type: "training" | "match";
          session_date: string;
          duration_minutes: number | null;
          notes: string | null;
        };
        await updateAttendanceSession({
          data: { id: op.session_id, ...payload },
        });
        await clearSessionPendingFlag(op.session_id);
        break;
      }
      case "archive_session": {
        await archiveAttendanceSession({ data: { id: op.session_id } });
        break;
      }
      case "bulk_mark": {
        const payload = op.payload as {
          entries: Array<{
            player_id: string;
            status: "present" | "absent" | "late" | "excused" | "injured";
            notes: string | null;
          }>;
        };
        await bulkMarkAttendance({
          data: {
            sessionId: op.session_id,
            entries: payload.entries.map((e) => ({
              player_id: e.player_id,
              status: e.status,
              notes: e.notes,
            })),
          },
        });
        await clearSessionPendingFlag(op.session_id);
        break;
      }
    }
    await removeOutboxOp(op.op_id);
    return { ok: true };
  } catch (err) {
    const msg = (err as Error).message || "Sync failed";
    await markOpFailed(op.op_id, msg);
    await markSessionFailed(op.session_id, true);
    return { ok: false, error: msg };
  }
}

export async function drainOnce(): Promise<{ processed: number; failed: number }> {
  if (running) return { processed: 0, failed: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { processed: 0, failed: 0 };
  }
  running = true;
  let processed = 0;
  let failed = 0;
  try {
    const all = await outboxAll();
    // Deterministic order: create_session first (so dependents can bind to real id),
    // then FIFO by created_at.
    const sorted = [...all].sort((a, b) => {
      if (a.kind === "create_session" && b.kind !== "create_session") return -1;
      if (b.kind === "create_session" && a.kind !== "create_session") return 1;
      return a.created_at.localeCompare(b.created_at);
    });

    for (const op of sorted) {
      // Retry back-off: skip ops whose next attempt time has not arrived.
      if (op.attempts > 0) {
        const delay = RETRY_DELAYS_MS[Math.min(op.attempts, RETRY_DELAYS_MS.length - 1)];
        const nextAt = new Date(op.created_at).getTime() + delay;
        if (Date.now() < nextAt) continue;
      }
      const result = await runOp(op);
      if (result.ok) processed += 1;
      else failed += 1;
    }
  } finally {
    running = false;
    lastRunAt = Date.now();
    if (processed > 0 || failed > 0) {
      scheduleQueryInvalidations();
      if (processed > 0 && failed === 0) {
        toast.success(
          processed === 1
            ? "Synced 1 offline change"
            : `Synced ${processed} offline changes`,
        );
      } else if (failed > 0) {
        toast.error(
          failed === 1
            ? "1 offline change failed to sync — will retry"
            : `${failed} offline changes failed to sync — will retry`,
        );
      }
    }
  }
  return { processed, failed };
}

function onOnline() {
  void drainOnce();
}

export function startSyncEngine(qc: QueryClient) {
  if (started) return;
  started = true;
  queryClient = qc;

  if (typeof window !== "undefined") {
    window.addEventListener("online", onOnline);
    intervalId = window.setInterval(() => {
      void drainOnce();
    }, 30_000);
    // Initial run on startup so any queue left from last session is processed.
    setTimeout(() => void drainOnce(), 1500);
  }
}

export function stopSyncEngine() {
  if (!started) return;
  started = false;
  queryClient = null;
  if (typeof window !== "undefined") {
    window.removeEventListener("online", onOnline);
    if (intervalId !== null) window.clearInterval(intervalId);
    intervalId = null;
  }
}

export function getLastRunAt() {
  return lastRunAt;
}

export async function retryNow() {
  await drainOnce();
}
