import type { DesktopShell, LocalMediaFile } from "../../core/contracts";
import type { Logger } from "../../core/logger";
import type { FrameRateSource } from "../../core/video/video-store";
import type { PeriodMarks } from "../../core/video/periods";
import { z } from "zod";

/**
 * Local video cache/index: remembers every file the analyst opened, its
 * technical details, period kick-offs and last position. Only metadata is
 * stored — never video data.
 */
export interface MediaIndexEntry {
  readonly key: string;
  readonly path: string;
  readonly name: string;
  readonly sizeBytes: number | null;
  readonly modifiedAt: number | null;
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly frameRate: number;
  readonly frameRateSource: FrameRateSource;
  readonly periodMarks: PeriodMarks;
  readonly lastPositionSeconds: number;
  readonly lastOpenedAt: string;
}

export interface KeyValueStore {
  read(name: string): Promise<string | null>;
  write(name: string, value: string): Promise<void>;
}

export interface MediaIndex {
  load(): Promise<void>;
  get(key: string): MediaIndexEntry | null;
  list(): readonly MediaIndexEntry[];
  upsert(entry: MediaIndexEntry): void;
  patch(key: string, patch: Partial<Omit<MediaIndexEntry, "key">>): void;
  remove(key: string): void;
  flush(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

const INDEX_FILE = "index/media-index.json";
const MAX_ENTRIES = 200;

const entrySchema = z.object({
  key: z.string(),
  path: z.string(),
  name: z.string(),
  sizeBytes: z.number().nullable(),
  modifiedAt: z.number().nullable(),
  durationSeconds: z.number(),
  width: z.number(),
  height: z.number(),
  frameRate: z.number().positive(),
  frameRateSource: z.enum(["assumed", "measured", "probed", "manual"]),
  periodMarks: z.record(z.string(), z.number()),
  lastPositionSeconds: z.number(),
  lastOpenedAt: z.string(),
});
const fileSchema = z.object({ version: z.literal(1), entries: z.array(entrySchema) });

/** Same path + size + modified time = same file; a re-encoded file gets a fresh entry. */
export function mediaKey(file: Pick<LocalMediaFile, "path" | "sizeBytes" | "modifiedAt">): string {
  return `${file.path}::${file.sizeBytes ?? "?"}::${file.modifiedAt ?? "?"}`;
}

export function createMediaIndex(
  store: KeyValueStore,
  logger: Logger,
  options: { debounceMs?: number } = {},
): MediaIndex {
  const log = logger.child("media-index");
  const entries = new Map<string, MediaIndexEntry>();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  let sorted: MediaIndexEntry[] | null = null;

  const notify = () => {
    sorted = null;
    listeners.forEach((l) => l());
  };
  const schedule = () => {
    dirty = true;
    notify();
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void index.flush(), options.debounceMs ?? 600);
  };

  const index: MediaIndex = {
    async load() {
      try {
        const raw = await store.read(INDEX_FILE);
        if (!raw) return;
        const parsed = fileSchema.safeParse(JSON.parse(raw));
        if (!parsed.success) {
          log.warn("Media index unreadable; starting fresh");
          return;
        }
        entries.clear();
        for (const entry of parsed.data.entries) entries.set(entry.key, entry as MediaIndexEntry);
        sorted = null;
        notify();
      } catch (cause) {
        log.warn("Media index could not be loaded", cause);
      }
    },
    get: (key) => entries.get(key) ?? null,
    // Stable reference between changes so React can subscribe to it.
    list: () => (sorted ??= [...entries.values()].sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt))),
    upsert(entry) {
      entries.set(entry.key, entry);
      sorted = null;
      for (const stale of index.list().slice(MAX_ENTRIES)) entries.delete(stale.key);
      schedule();
    },
    patch(key, patch) {
      const existing = entries.get(key);
      if (!existing) return;
      entries.set(key, { ...existing, ...patch });
      schedule();
    },
    remove(key) {
      if (entries.delete(key)) schedule();
    },
    async flush() {
      if (timer) clearTimeout(timer);
      timer = null;
      if (!dirty) return;
      dirty = false;
      try {
        await store.write(INDEX_FILE, JSON.stringify({ version: 1, entries: [...entries.values()] }));
      } catch (cause) {
        dirty = true;
        log.warn("Media index could not be saved", cause);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return index;
}

const shellWrites = new WeakMap<DesktopShell, Promise<void>>();

/** Index persistence through the desktop shell (app cache folder / browser storage). */
export function shellKeyValueStore(shell: DesktopShell): KeyValueStore {
  return {
    async read(name) {
      await shellWrites.get(shell)?.catch(() => undefined);
      const result = await shell.readText(name);
      if (!result.ok) throw result.error;
      return result.value;
    },
    async write(name, value) {
      const pending = (shellWrites.get(shell) ?? Promise.resolve()).catch(() => undefined).then(async () => {
        const result = await shell.writeText(name, value);
        if (!result.ok) throw result.error;
      });
      shellWrites.set(shell, pending);
      await pending;
    },
  };
}

export function memoryKeyValueStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    read: async (name) => data.get(name) ?? null,
    write: async (name, value) => {
      data.set(name, value);
    },
  };
}
