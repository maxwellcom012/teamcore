import type { PlayerForegroundProvider } from "../../core/contracts";
import type { TrackedMask } from "./player-tracker";

/**
 * Per-player, per-frame masks from the tracker (plus manual corrections).
 * Lives outside React; the foreground provider composites real video pixels
 * through these masks — no colour keying anywhere.
 */
export interface TrackedPlayer {
  readonly trackingId: string;
  readonly label: string;
  readonly color: string;
  readonly visible: boolean;
}

const COLORS = ["#22d3ee", "#f59e0b", "#a3e635", "#f472b6", "#60a5fa", "#fb7185", "#34d399", "#c084fc"];
export const MAX_TRACKED_PLAYERS = 22;

export function createTrackStore() {
  let players: TrackedPlayer[] = [];
  const masks = new Map<string, Map<number, TrackedMask>>();
  const listeners = new Set<() => void>();
  let version = 0;
  const emit = () => {
    version += 1;
    listeners.forEach((l) => l());
  };

  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    version: () => version,
    players: () => players,
    upsertPlayer(trackingId: string) {
      if (players.some((p) => p.trackingId === trackingId)) return;
      players = [...players, { trackingId, label: `Player ${players.length + 1}`, color: COLORS[players.length % COLORS.length]!, visible: true }];
      emit();
    },
    toggle(trackingId: string) {
      players = players.map((p) => (p.trackingId === trackingId ? { ...p, visible: !p.visible } : p));
      emit();
    },
    remove(trackingId: string) {
      players = players.filter((p) => p.trackingId !== trackingId);
      masks.delete(trackingId);
      emit();
    },
    clear() {
      players = [];
      masks.clear();
      emit();
    },
    put(list: readonly TrackedMask[], { dropAfter }: { dropAfter?: boolean } = {}) {
      for (const m of list) {
        let byFrame = masks.get(m.trackingId);
        if (!byFrame) masks.set(m.trackingId, (byFrame = new Map()));
        if (dropAfter) for (const f of [...byFrame.keys()]) if (f > m.frame) byFrame.delete(f);
        byFrame.set(m.frame, m);
      }
      emit();
    },
    /** Exact frame, else the neighbour within `tolerance` frames. */
    maskAt(trackingId: string, frame: number, tolerance = 1): TrackedMask | null {
      const byFrame = masks.get(trackingId);
      if (!byFrame) return null;
      for (let d = 0; d <= tolerance; d += 1) {
        const m = byFrame.get(frame - d) ?? byFrame.get(frame + d);
        if (m) return m;
      }
      return null;
    },
    trackedFrames(trackingId: string): number {
      return masks.get(trackingId)?.size ?? 0;
    },
  };
}

export type TrackStore = ReturnType<typeof createTrackStore>;

/** Union of visible players' masks as a work-size canvas (white = player). */
export function unionMaskCanvas(store: TrackStore, frame: number): HTMLCanvasElement | null {
  const active = store
    .players()
    .filter((p) => p.visible)
    .map((p) => store.maskAt(p.trackingId, frame))
    .filter((m): m is TrackedMask => !!m && !m.empty);
  if (active.length === 0) return null;
  const { width, height } = active[0]!;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(width, height);
  for (const m of active) {
    if (m.width !== width || m.height !== height) continue;
    for (let i = 0; i < m.alpha.length; i += 1) {
      const a = m.alpha[i]!;
      if (a > img.data[i * 4 + 3]!) {
        img.data[i * 4] = 255;
        img.data[i * 4 + 1] = 255;
        img.data[i * 4 + 2] = 255;
        img.data[i * 4 + 3] = a;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Real player foreground: the current video frame clipped to the tracked
 * players' masks, painted between ground and above-player annotations.
 */
export function createTrackedForeground(store: TrackStore, frameSource: () => CanvasImageSource | null): PlayerForegroundProvider {
  return {
    id: "sam2-tracked-foreground",
    available: true,
    reason: null,
    async foregroundAt(clock, size) {
      const mask = unionMaskCanvas(store, clock.frame);
      const source = frameSource();
      if (!mask || !source || size.width === 0) return null;
      const out = document.createElement("canvas");
      out.width = size.width;
      out.height = size.height;
      const ctx = out.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      // Slight feather softens the up-scaled mask edge.
      ctx.filter = "blur(0.6px)";
      ctx.drawImage(mask, 0, 0, size.width, size.height);
      ctx.filter = "none";
      ctx.globalCompositeOperation = "source-in";
      ctx.drawImage(source, 0, 0, size.width, size.height);
      return out;
    },
  };
}
