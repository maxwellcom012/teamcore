// Video Library — resumable clip export queue.
//
// Cutting happens in the browser (the server runtime has no video tooling and
// local match files never leave the analyst's device), so a long export must be
// able to survive navigation and even closing the app. Every job and every clip
// that has already been cut is stored in IndexedDB: on the next visit the queue
// picks up at the first clip that is still missing and nothing is cut twice.
//
// The clip windows themselves are never invented here — they arrive already
// resolved by `video-clip.ts` (tagged timing + the analyst's pre/post-roll).

import { buildClipManifest, clipFileName, folderName, uniqueFileName, type ClipExportRow } from "./clip-export";
import { cutClip, type ClipCutRequest } from "./clip-cutter";

export type JobStatus = "preparing" | "ready" | "failed" | "cancelled";

export interface QueuedClip extends ClipCutRequest {
  fileName: string;
}

export interface ExportJob {
  /** Same id as the clip_exports row, so the two never drift apart. */
  id: string;
  playlistId: string | null;
  playlistName: string;
  folder: string;
  clips: QueuedClip[];
  skipped: ClipExportRow[];
  rows: ClipExportRow[];
  status: JobStatus;
  createdAt: string;
  /** Live progress of the clip being cut, 0..1. */
  activeProgress: number;
  activeFileName: string | null;
}

export interface JobSnapshot {
  id: string;
  status: JobStatus;
  total: number;
  readyCount: number;
  failedCount: number;
  sizeBytes: number;
  activeProgress: number;
  activeFileName: string | null;
}

const DB_NAME = "shabana-clip-exports";
const DB_VERSION = 1;
const JOBS = "jobs";
const CLIPS = "clips";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Storage unavailable"));
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(JOBS)) db.createObjectStore(JOBS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(CLIPS)) {
        const store = db.createObjectStore(CLIPS, { keyPath: "key" });
        store.createIndex("jobId", "jobId");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Storage unavailable"));
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(store, mode);
        const request = run(transaction.objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Storage error"));
      }),
  );
}

interface StoredClip {
  key: string;
  jobId: string;
  fileName: string;
  bytes: Uint8Array;
  order: number;
}

const clipKey = (jobId: string, fileName: string) => `${jobId}::${fileName}`;

async function readJobs(): Promise<ExportJob[]> {
  try {
    return (await tx<ExportJob[]>(JOBS, "readonly", (s) => s.getAll() as IDBRequest<ExportJob[]>)) ?? [];
  } catch {
    return [];
  }
}

async function readJob(id: string): Promise<ExportJob | undefined> {
  try {
    return await tx<ExportJob | undefined>(JOBS, "readonly", (s) => s.get(id) as IDBRequest<ExportJob | undefined>);
  } catch {
    return undefined;
  }
}

async function writeJob(job: ExportJob): Promise<void> {
  await tx(JOBS, "readwrite", (s) => s.put(job));
}

async function storedClips(jobId: string): Promise<StoredClip[]> {
  try {
    const db = await openDb();
    return await new Promise<StoredClip[]>((resolve, reject) => {
      const request = db.transaction(CLIPS, "readonly").objectStore(CLIPS).index("jobId").getAll(jobId);
      request.onsuccess = () => resolve((request.result as StoredClip[]) ?? []);
      request.onerror = () => reject(request.error ?? new Error("Storage error"));
    });
  } catch {
    return [];
  }
}

async function dropClips(jobId: string): Promise<void> {
  const rows = await storedClips(jobId);
  for (const row of rows) await tx(CLIPS, "readwrite", (s) => s.delete(row.key));
}

// ---------------------------------------------------------------------------
// Listeners
// ---------------------------------------------------------------------------

type Listener = (snapshots: Record<string, JobSnapshot>) => void;
const listeners = new Set<Listener>();
let snapshots: Record<string, JobSnapshot> = {};

function emit() {
  const frozen = { ...snapshots };
  for (const l of listeners) l(frozen);
}

export function subscribeExportJobs(listener: Listener): () => void {
  listeners.add(listener);
  listener({ ...snapshots });
  return () => listeners.delete(listener);
}

export function exportJobSnapshots(): Record<string, JobSnapshot> {
  return { ...snapshots };
}

async function refreshSnapshot(job: ExportJob): Promise<JobSnapshot> {
  const clips = await storedClips(job.id);
  const snapshot: JobSnapshot = {
    id: job.id,
    status: job.status,
    total: job.clips.length + job.skipped.length,
    readyCount: clips.length,
    failedCount: job.rows.filter((r) => r.status === "failed").length + job.skipped.length,
    sizeBytes: clips.reduce((sum, c) => sum + c.bytes.byteLength, 0),
    activeProgress: job.activeProgress,
    activeFileName: job.activeFileName,
  };
  snapshots = { ...snapshots, [job.id]: snapshot };
  emit();
  return snapshot;
}

/** The library page reports progress to the server through this hook. */
type Reporter = (update: {
  id: string;
  status: JobStatus;
  ready_count: number;
  failed_count: number;
  size_bytes: number;
}) => void;

let reporter: Reporter | null = null;

export function setExportReporter(fn: Reporter | null): void {
  reporter = fn;
}

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

let pumping = false;

export async function enqueueExportJob(input: {
  id: string;
  playlistId: string | null;
  playlistName: string;
  clips: readonly ClipCutRequest[];
  skipped: readonly ClipExportRow[];
}): Promise<void> {
  const taken = new Set<string>();
  const job: ExportJob = {
    id: input.id,
    playlistId: input.playlistId,
    playlistName: input.playlistName,
    folder: folderName(input.playlistName),
    clips: input.clips.map((c) => ({ ...c, fileName: uniqueFileName(taken, clipFileName(c)) })),
    skipped: input.skipped.map((s) => ({ ...s, status: "skipped" as const })),
    rows: [],
    status: "preparing",
    createdAt: new Date().toISOString(),
    activeProgress: 0,
    activeFileName: null,
  };
  await writeJob(job);
  await refreshSnapshot(job);
  void pump();
}

/** Called once when the app starts: continues any job left unfinished. */
export async function resumeExportJobs(): Promise<void> {
  const jobs = await readJobs();
  for (const job of jobs) await refreshSnapshot(job);
  void pump();
}

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      const jobs = (await readJobs())
        .filter((j) => j.status === "preparing")
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const job = jobs[0];
      if (!job) return;
      await runJob(job.id);
    }
  } finally {
    pumping = false;
  }
}

async function runJob(id: string): Promise<void> {
  for (;;) {
    const job = await readJob(id);
    if (!job || job.status !== "preparing") return;

    const done = new Set((await storedClips(id)).map((c) => c.fileName));
    const failed = new Set(job.rows.filter((r) => r.status === "failed").map((r) => clipFileName(r)));
    const next = job.clips.find((c) => !done.has(c.fileName) && !failed.has(c.fileName));

    if (!next) {
      const readyCount = done.size;
      const failedCount = failed.size + job.skipped.length;
      const finished: ExportJob = {
        ...job,
        status: readyCount === 0 ? "failed" : "ready",
        activeProgress: 0,
        activeFileName: null,
      };
      await writeJob(finished);
      const snapshot = await refreshSnapshot(finished);
      reporter?.({
        id,
        status: finished.status,
        ready_count: readyCount,
        failed_count: failedCount,
        size_bytes: snapshot.sizeBytes,
      });
      return;
    }

    await writeJob({ ...job, activeFileName: next.fileName, activeProgress: 0 });
    await refreshSnapshot({ ...job, activeFileName: next.fileName, activeProgress: 0 });

    let lastEmit = 0;
    try {
      const bytes = await cutClip(next, (p) => {
        const now = Date.now();
        if (now - lastEmit < 400) return;
        lastEmit = now;
        snapshots = {
          ...snapshots,
          [id]: { ...(snapshots[id] as JobSnapshot), activeProgress: p, activeFileName: next.fileName },
        };
        emit();
      });
      await tx(CLIPS, "readwrite", (s) =>
        s.put({ key: clipKey(id, next.fileName), jobId: id, fileName: next.fileName, bytes, order: next.order } satisfies StoredClip),
      );
      const current = (await readJob(id)) ?? job;
      await writeJob({
        ...current,
        rows: [...current.rows.filter((r) => clipFileName(r) !== next.fileName), { ...next, status: "ready" }],
        activeProgress: 0,
        activeFileName: null,
      });
    } catch (error) {
      const current = (await readJob(id)) ?? job;
      if (current.status !== "preparing") return;
      await writeJob({
        ...current,
        rows: [
          ...current.rows.filter((r) => clipFileName(r) !== next.fileName),
          {
            ...next,
            status: "failed",
            reason: error instanceof Error ? error.message : "Unknown error",
          },
        ],
        activeProgress: 0,
        activeFileName: null,
      });
    }

    const after = await readJob(id);
    if (after) {
      const snapshot = await refreshSnapshot(after);
      reporter?.({
        id,
        status: "preparing",
        ready_count: snapshot.readyCount,
        failed_count: snapshot.failedCount,
        size_bytes: snapshot.sizeBytes,
      });
    }
  }
}

export async function cancelExportJob(id: string): Promise<void> {
  const job = await readJob(id);
  if (!job) return;
  await writeJob({ ...job, status: "cancelled", activeFileName: null, activeProgress: 0 });
  await dropClips(id);
  await refreshSnapshot({ ...job, status: "cancelled" });
}

export async function deleteExportJob(id: string): Promise<void> {
  await dropClips(id);
  try {
    await tx(JOBS, "readwrite", (s) => s.delete(id));
  } catch {
    /* already gone */
  }
  const next = { ...snapshots };
  delete next[id];
  snapshots = next;
  emit();
}

/** Packs the clips already stored for a finished job into one ZIP. */
export async function buildExportZip(id: string): Promise<{ blob: Blob; fileName: string } | null> {
  const job = await readJob(id);
  if (!job) return null;
  const clips = (await storedClips(id)).sort((a, b) => a.order - b.order);
  if (clips.length === 0) return null;

  const files: Record<string, Uint8Array> = {};
  for (const clip of clips) files[`${job.folder}/${clip.fileName}`] = clip.bytes;
  const rows = [...job.rows, ...job.skipped].sort((a, b) => a.order - b.order);
  files[`${job.folder}/clips.txt`] = new TextEncoder().encode(buildClipManifest(job.playlistName, rows));

  const { zip } = await import("fflate");
  const zipped = await new Promise<Uint8Array>((resolve, reject) => {
    // Video is already compressed: store-only keeps packing fast.
    zip(files, { level: 0 }, (err, data) => (err ? reject(err) : resolve(data)));
  });
  return {
    blob: new Blob([zipped as unknown as BlobPart], { type: "application/zip" }),
    fileName: `${job.folder}.zip`,
  };
}
