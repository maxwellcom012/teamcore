import { useEffect, useSyncExternalStore } from "react";
import type { VideoEngine } from "../core/contracts";
import type { PauseBlock } from "../core/contracts/telestration-engine";
import type { EditorStore } from "./document";
import { pausesOf } from "./timing";

/** Where playback is inside a pause block: the frame it holds and how long it has held it. */
export interface HoldState {
  readonly frame: number;
  readonly elapsed: number;
  readonly running: boolean;
}

export interface HoldStore {
  get(): HoldState | null;
  set(next: HoldState | null): void;
  subscribe(listener: () => void): () => void;
}

export function createHoldStore(): HoldStore {
  let state: HoldState | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next) {
      if (next === state || (next && state && next.frame === state.frame && next.elapsed === state.elapsed && next.running === state.running)) return;
      state = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export function useHold(store: HoldStore): HoldState | null {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Seconds already held on this video frame (0 before the pause, its full length after it). */
export function holdOn(state: HoldState | null, frame: number): number {
  return state && state.frame === frame ? state.elapsed : 0;
}

/**
 * Plays pause blocks in the preview: when playback reaches a paused frame the
 * picture stops there for the block's length while the graphics keep moving,
 * then playback goes on by itself. Play during a pause skips the rest of it.
 */
export function usePausePlayback(engine: VideoEngine | null, editor: EditorStore, hold: HoldStore, enabled: () => boolean): void {
  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    let previous = engine.store.get().currentTime;
    let active: PauseBlock | null = null;
    let settling = false;
    let startedAt = 0;
    let generation = 0;
    let sourcePath = engine.store.get().file?.path;
    const played = new Set<string>();

    const finish = (completed: boolean) => {
      cancelAnimationFrame(raf);
      generation += 1;
      const block = active;
      active = null;
      settling = false;
      if (!block) return;
      if (completed) played.add(block.id);
      hold.set(completed ? { frame: block.frame, elapsed: block.seconds, running: false } : null);
    };
    const tick = () => {
      if (!active) return;
      if (!enabled() || !pausesOf(editor.get().scene).some(p => p.id === active?.id && p.frame === active.frame)) { finish(false); return; }
      const elapsed = (performance.now() - startedAt) / 1000;
      if (elapsed >= active.seconds) {
        finish(true);
        void engine.play();
        return;
      }
      hold.set({ frame: active.frame, elapsed, running: true });
      raf = requestAnimationFrame(tick);
    };

    const unsubscribe = engine.store.subscribe((state) => {
      const fps = state.frameRate > 0 ? state.frameRate : 30;
      const now = state.currentTime;
      if (state.file?.path !== sourcePath || state.status !== "ready") {
        sourcePath = state.file?.path; finish(false); played.clear(); hold.set(null); previous = now; return;
      }
      const pauses = pausesOf(editor.get().scene);
      for (const p of pauses) if (now < p.frame / fps - 0.05) played.delete(p.id);
      if (active) {
        // Play pressed during the pause skips the rest of it; moving elsewhere leaves it.
        // While the picture is still coming to rest on the paused frame nothing is decided.
        if (settling) { previous = now; return; }
        if (state.playing) finish(true);
        else if (state.frame !== active.frame) finish(false);
        previous = now;
        return;
      }
      const held = hold.get();
      if (held && held.frame !== state.frame) hold.set(null);
      if (state.playing && state.status === "ready" && enabled()) {
        const hit = pauses.find((p) => !played.has(p.id) && ((previous < p.frame / fps && now >= p.frame / fps) || state.frame === p.frame));
        if (hit) {
          const already = held && held.frame === hit.frame && held.elapsed < hit.seconds ? held.elapsed : 0;
          active = hit;
          settling = true;
          const token = ++generation;
          hold.set({ frame: hit.frame, elapsed: already, running: false });
          engine.pause();
          void engine.seek((hit.frame + 0.5) / fps).then(result => {
            if (token !== generation || active?.id !== hit.id) return;
            settling = false;
            if (!result.ok || engine.store.get().frame !== hit.frame) { finish(false); return; }
            // Decoder seek time is not part of the hold; start only on the settled frame.
            startedAt = performance.now() - already * 1000;
            hold.set({ frame: hit.frame, elapsed: already, running: true });
            raf = requestAnimationFrame(tick);
          });
        }
      }
      previous = now;
    });
    const unsubscribeEditor = editor.subscribe(() => {
      if (!active) return;
      const next = pausesOf(editor.get().scene).find(p => p.id === active?.id);
      if (!next || next.frame !== active.frame) finish(false);
      else active = next;
    });
    return () => {
      unsubscribe();
      unsubscribeEditor();
      generation += 1;
      cancelAnimationFrame(raf);
      hold.set(null);
    };
  }, [engine, editor, hold, enabled]);
}
