import type { AnnotationScene, PlayerForegroundProvider } from "../core/contracts/telestration-engine";
import type { KeyValueStore } from "../services/video/media-index";
import type { Logger } from "../core/logger";
import type { EditorStore } from "./document";
import { emptyScene } from "./document";
import { restoreSceneMotion } from "./motion";
import type { LocalMediaFile } from "../core/contracts";

function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function sceneFile(clipKey: string): string {
  return `scenes/${hash(clipKey)}.json`;
}

/** Failed reads preserve saved work and permit switching/closing; pending reads must settle first. */
export function sceneSaveMode(status: string, loaded: boolean, failed: boolean, matchesSource: boolean): "write" | "preserve" | "wait" {
  if (status === "ready") {
    if (loaded && matchesSource) return "write";
    if (!failed) return "wait";
  }
  return "preserve";
}

export async function loadScene(kv: KeyValueStore, clipKey: string, logger: Logger): Promise<AnnotationScene> {
  try {
    const raw = await kv.read(sceneFile(clipKey));
    if (!raw) return emptyScene(clipKey);
    const parsed = JSON.parse(raw) as AnnotationScene;
    if (parsed.clipKey !== clipKey || !Array.isArray(parsed.annotations)) throw new Error("The saved drawing document does not match this source.");
    // Scenes saved before animations existed have no motion data and stay valid static graphics.
    return restoreSceneMotion({ ...emptyScene(clipKey), ...parsed });
  } catch (cause) {
    logger.warn("Saved drawings could not be read; the document was preserved", cause);
    throw cause;
  }
}

/** Recovery uses an explicit saved source/scene pair, never a filename guess. */
export async function loadWorkspaceScene(kv: KeyValueStore, clipKey: string, source: LocalMediaFile, userId: string, logger: Logger): Promise<AnnotationScene> {
  const raw = await kv.read(sceneFile(clipKey));
  if (raw) return loadScene(kv, clipKey, logger);
  const saved = await kv.read(`workspace/session-${userId}.json`);
  if (saved) {
    const snapshot = JSON.parse(saved) as { source?: LocalMediaFile; scene?: AnnotationScene };
    const identity = snapshot.source;
    if (identity?.path === source.path && identity.sizeBytes === source.sizeBytes && identity.modifiedAt === source.modifiedAt && snapshot.scene?.clipKey !== "none" && Array.isArray(snapshot.scene?.annotations)) {
      return restoreSceneMotion({ ...snapshot.scene, clipKey });
    }
  }
  return emptyScene(clipKey);
}

/** Saves the scene (drawings for this video) shortly after every change. */
export function autosaveScene(store: EditorStore, kv: KeyValueStore, logger: Logger, delayMs = 0): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = store.get().scene;
  const save = (scene: AnnotationScene) => {
    if (scene.clipKey === "none") return;
    void kv.write(sceneFile(scene.clipKey), JSON.stringify(scene)).catch((cause) => logger.warn("Drawings could not be saved", cause));
  };
  const unsubscribe = store.subscribe((state) => {
    if (state.scene === last) return;
    last = state.scene;
    if (timer) clearTimeout(timer);
    const scene = state.scene;
    timer = setTimeout(() => save(scene), delayMs);
  });
  return () => {
    if (timer) {
      clearTimeout(timer);
      save(last);
    }
    unsubscribe();
  };
}

/** Honest default: no player isolation is connected, so nothing is painted in that slot. */
export const noPlayerForeground: PlayerForegroundProvider = {
  id: "none",
  available: false,
  reason: "Automatic player isolation is not connected yet.",
  foregroundAt: async () => null,
};
