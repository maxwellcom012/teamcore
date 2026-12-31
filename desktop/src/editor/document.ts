import type {
  Annotation,
  AnnotationLayer,
  AnnotationScene,
  PitchCalibration,
  Point,
} from "../core/contracts/telestration-engine";
import { cloneMotion } from "../core/motion/model";

/**
 * Editor document + history. Lives outside React. Gestures (drag, handle
 * moves, transforms) call begin() once, preview() on every pointer move and
 * end() once, which records exactly one undo step per gesture.
 */
export interface EditorState {
  readonly scene: AnnotationScene;
  readonly selection: readonly string[];
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export interface EditorStore {
  get(): EditorState;
  subscribe(listener: (state: EditorState) => void): () => void;
  /** Replace the whole scene (loading a video) and clear history. */
  load(scene: AnnotationScene): void;
  /** One-shot change recorded as its own undo step. */
  apply(change: (scene: AnnotationScene) => AnnotationScene): void;
  begin(): void;
  preview(change: (scene: AnnotationScene) => AnnotationScene): void;
  end(): void;
  undo(): void;
  redo(): void;
  select(ids: readonly string[]): void;
}

const HISTORY_LIMIT = 200;

export function emptyScene(clipKey: string): AnnotationScene {
  return {
    id: `scene-${clipKey}`,
    clipKey,
    annotations: [],
    layerVisibility: { ground: true, above: true, screen: true },
    updatedAt: new Date().toISOString(),
  };
}

export function createEditorStore(initial: AnnotationScene = emptyScene("none")): EditorStore {
  let scene = initial;
  let selection: readonly string[] = [];
  let past: AnnotationScene[] = [];
  let future: AnnotationScene[] = [];
  let gestureStart: AnnotationScene | null = null;
  let state: EditorState = snapshot();
  const listeners = new Set<(s: EditorState) => void>();

  function snapshot(): EditorState {
    return { scene, selection, canUndo: past.length > 0, canRedo: future.length > 0 };
  }
  function emit() {
    // Drop selection of objects that no longer exist.
    const ids = new Set(scene.annotations.map((a) => a.id));
    if (selection.some((id) => !ids.has(id))) selection = selection.filter((id) => ids.has(id));
    state = snapshot();
    listeners.forEach((l) => l(state));
  }
  function stamp(next: AnnotationScene): AnnotationScene {
    return next === scene ? scene : { ...next, updatedAt: new Date().toISOString() };
  }
  function push(previous: AnnotationScene) {
    past.push(previous);
    if (past.length > HISTORY_LIMIT) past = past.slice(-HISTORY_LIMIT);
    future = [];
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load(next) {
      scene = next;
      selection = [];
      past = [];
      future = [];
      gestureStart = null;
      emit();
    },
    apply(change) {
      if (gestureStart) return;
      const next = change(scene);
      if (next === scene) return;
      push(scene);
      scene = stamp(next);
      emit();
    },
    begin() {
      gestureStart ??= scene;
    },
    preview(change) {
      const next = change(scene);
      if (next === scene) return;
      scene = next;
      emit();
    },
    end() {
      if (!gestureStart) return;
      if (gestureStart !== scene) {
        push(gestureStart);
        scene = stamp(scene);
      }
      gestureStart = null;
      emit();
    },
    undo() {
      if (gestureStart || past.length === 0) return;
      future.push(scene);
      scene = past.pop()!;
      emit();
    },
    redo() {
      if (gestureStart || future.length === 0) return;
      past.push(scene);
      scene = future.pop()!;
      emit();
    },
    select(ids) {
      selection = [...new Set(ids)];
      emit();
    },
  };
}

// ---- pure scene operations ---------------------------------------------

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `a-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export const add = (annotation: Annotation) => (scene: AnnotationScene): AnnotationScene => ({
  ...scene,
  annotations: [...scene.annotations, annotation],
});

export const update =
  (ids: readonly string[], patch: (a: Annotation) => Annotation) =>
  (scene: AnnotationScene): AnnotationScene => {
    let changed = false;
    const annotations = scene.annotations.map((a) => {
      if (!ids.includes(a.id)) return a;
      const next = patch(a);
      if (next !== a) changed = true;
      return next;
    });
    return changed ? { ...scene, annotations } : scene;
  };

export const remove = (ids: readonly string[]) => (scene: AnnotationScene): AnnotationScene => {
  const annotations = scene.annotations.filter((a) => !ids.includes(a.id) || a.locked);
  return annotations.length === scene.annotations.length ? scene : { ...scene, annotations };
};

const OFFSET = 0.02;
function offsetPoint(p: Point): Point {
  return { x: p.x + OFFSET, y: p.y + OFFSET };
}

export function translate(a: Annotation, dx: number, dy: number): Annotation {
  if (dx === 0 && dy === 0) return a;
  if ("box" in a) return { ...a, box: { ...a.box, x: a.box.x + dx, y: a.box.y + dy } };
  const moved = a.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  return { ...a, points: moved } as Annotation;
}

/** Duplicates get new ids, a small offset and land right above their source. Returns new ids. */
export function duplicate(ids: readonly string[]): {
  change: (scene: AnnotationScene) => AnnotationScene;
  newIds: string[];
} {
  const newIds: string[] = [];
  const idMap = new Map<string, string>();
  // Copies of grouped graphics form a new group of their own.
  const groupMap = new Map<string, string>();
  for (const id of ids) {
    const fresh = newId();
    idMap.set(id, fresh);
    newIds.push(fresh);
  }
  const change = (scene: AnnotationScene): AnnotationScene => {
    const annotations: Annotation[] = [];
    for (const a of scene.annotations) {
      annotations.push(a);
      const fresh = idMap.get(a.id);
      if (!fresh) continue;
      const copy = "box" in a
        ? { ...a, box: { ...a.box, x: a.box.x + OFFSET, y: a.box.y + OFFSET } }
        : ({ ...a, points: a.points.map(offsetPoint) } as Annotation);
      annotations.push({ ...copy, id: fresh, name: `${a.name} copy`, locked: false, ...(a.motion ? { motion: cloneMotion(a.motion) } : {}), ...(a.groupId ? { groupId: groupMap.get(a.groupId) ?? (groupMap.set(a.groupId, newId()), groupMap.get(a.groupId)!) } : {}) } as Annotation);
    }
    return { ...scene, annotations };
  };
  return { change, newIds };
}

export type OrderMove = "front" | "back" | "forward" | "backward";

export const reorder = (ids: readonly string[], move: OrderMove) => (scene: AnnotationScene): AnnotationScene => {
  const list = [...scene.annotations];
  const picked = list.filter((a) => ids.includes(a.id));
  if (picked.length === 0) return scene;
  if (move === "front" || move === "back") {
    const rest = list.filter((a) => !ids.includes(a.id));
    const annotations = move === "front" ? [...rest, ...picked] : [...picked, ...rest];
    return { ...scene, annotations };
  }
  const step = move === "forward" ? 1 : -1;
  const order = move === "forward" ? [...list.keys()].reverse() : [...list.keys()];
  for (const i of order) {
    const j = i + step;
    if (!ids.includes(list[i]!.id) || j < 0 || j >= list.length || ids.includes(list[j]!.id)) continue;
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return { ...scene, annotations: list };
};

export const setLayerVisible = (layer: AnnotationLayer, visible: boolean) => (scene: AnnotationScene): AnnotationScene =>
  scene.layerVisibility[layer] === visible
    ? scene
    : { ...scene, layerVisibility: { ...scene.layerVisibility, [layer]: visible } };

/** Stores a pitch reading (replacing one with the same id) and makes the given drawings follow it. */
export const saveCalibration = (calibration: PitchCalibration, follow: readonly string[] = []) => (scene: AnnotationScene): AnnotationScene => ({
  ...scene,
  calibrations: [...(scene.calibrations ?? []).filter((c) => c.id !== calibration.id), calibration],
  annotations: follow.length ? scene.annotations.map((a) => (follow.includes(a.id) ? { ...a, calibrationId: calibration.id } : a)) : scene.annotations,
});

/** Removes a pitch reading; drawings that followed it go back to flat screen drawing. */
export const removeCalibration = (id: string) => (scene: AnnotationScene): AnnotationScene => {
  if (!(scene.calibrations ?? []).some((c) => c.id === id)) return scene;
  return {
    ...scene,
    calibrations: (scene.calibrations ?? []).filter((c) => c.id !== id),
    annotations: scene.annotations.map((a) => {
      if (a.calibrationId !== id) return a;
      const { calibrationId: _dropped, ...rest } = a;
      return rest as Annotation;
    }),
  };
};

// ---- groups, names, clipboard ------------------------------------------------

/** The given ids plus every other member of their groups, in paint order. */
export function expandGroups(scene: AnnotationScene, ids: readonly string[]): string[] {
  const groups = new Set(scene.annotations.filter((a) => ids.includes(a.id) && a.groupId).map((a) => a.groupId!));
  return scene.annotations.filter((a) => ids.includes(a.id) || (a.groupId && groups.has(a.groupId))).map((a) => a.id);
}

/** Puts the graphics in one group. Every graphic keeps its own style, timing and animation. */
export const group = (ids: readonly string[], groupId: string = newId()) => (scene: AnnotationScene): AnnotationScene => {
  const members = scene.annotations.filter((a) => ids.includes(a.id));
  if (members.length < 2 || members.every((a) => a.groupId && a.groupId === members[0]!.groupId)) return scene;
  return { ...scene, annotations: scene.annotations.map((a) => (ids.includes(a.id) ? { ...a, groupId } : a)) };
};

/** Dissolves the groups the given graphics belong to; nothing else about them changes. */
export const ungroup = (ids: readonly string[]) => (scene: AnnotationScene): AnnotationScene => {
  const groups = new Set(scene.annotations.filter((a) => ids.includes(a.id) && a.groupId).map((a) => a.groupId!));
  if (!groups.size) return scene;
  return { ...scene, annotations: scene.annotations.map((a) => {
    if (!a.groupId || !groups.has(a.groupId)) return a;
    const { groupId: _dropped, ...rest } = a;
    return rest as Annotation;
  }) };
};

export const rename = (id: string, name: string) => (scene: AnnotationScene): AnnotationScene => {
  const clean = name.trim().slice(0, 80);
  if (!clean) return scene;
  return update([id], (a) => (a.name === clean ? a : { ...a, name: clean }))(scene);
};

/** Graphics taken for the clipboard, in paint order. */
export function copyOf(scene: AnnotationScene, ids: readonly string[]): Annotation[] {
  return scene.annotations.filter((a) => ids.includes(a.id));
}

/** Pasted copies: new ids, a small offset, their animations and groups kept (as new groups), placed on top. */
export function paste(items: readonly Annotation[], at?: { startFrame: number }): { change: (scene: AnnotationScene) => AnnotationScene; newIds: string[] } {
  const groupMap = new Map<string, string>();
  const copies = items.map((a) => {
    const moved = translate(a, OFFSET, OFFSET);
    const shift = at ? at.startFrame - Math.min(...items.map((i) => i.startFrame)) : 0;
    const { groupId, track, ...rest } = moved;
    return {
      ...rest, id: newId(), name: `${a.name} copy`, locked: false,
      startFrame: a.startFrame + shift, endFrame: a.endFrame == null ? null : a.endFrame + shift,
      ...(track ? { track: track.map((k) => ({ ...k, frame: k.frame + shift })) } : {}),
      ...(a.motion ? { motion: cloneMotion(a.motion) } : {}),
      ...(groupId ? { groupId: groupMap.get(groupId) ?? (groupMap.set(groupId, newId()), groupMap.get(groupId)!) } : {}),
    } as Annotation;
  });
  return { newIds: copies.map((c) => c.id), change: (scene) => (copies.length ? { ...scene, annotations: [...scene.annotations, ...copies] } : scene) };
}
