import type { ClipFolder } from "../export/clip-library";

/**
 * Tagging board: one button per event. Pressing a button starts recording that
 * event at the playhead; pressing it again (or Space) ends it and saves the
 * clip into the button's folder.
 */
export interface TagButton {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly shape?: "rectangle" | "pill" | "circle";
  /** Clip folder the recorded clips are saved in. */
  readonly folderId: string;
  /** Position and size inside the board, in pixels. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** One key that presses this button ("" = none). */
  readonly hotkey: string;
  /** Seconds added before the press and after the release. */
  readonly lead: number;
  readonly lag: number;
}

export interface TagBoard {
  readonly buttons: readonly TagButton[];
  /** The floating board window, in screen pixels. */
  readonly panel: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly collapsed: boolean;
}

export interface ActiveTag {
  readonly buttonId: string;
  /** Clip start in the video, lead already applied. */
  readonly start: number;
  /** Playhead when the button was pressed. */
  readonly pressedAt: number;
}

export const TAG_COLORS = ["#38bdf8", "#34d399", "#fbbf24", "#f87171", "#c084fc", "#fb923c", "#f472b6", "#a3e635"] as const;
export const BUTTON_SIZE = { w: 132, h: 48 } as const;
const GAP = 8;
const COLUMNS = 3;
export const MIN_TAG_SECONDS = 0.3;

const slot = (index: number) => ({
  x: GAP + (index % COLUMNS) * (BUTTON_SIZE.w + GAP),
  y: GAP + Math.floor(index / COLUMNS) * (BUTTON_SIZE.h + GAP),
});

/** One button per clip folder, laid out in a grid. */
export function defaultBoard(folders: readonly ClipFolder[]): TagBoard {
  return {
    buttons: folders.map((folder, i) => ({
      id: `tag-${folder.id}`, label: folder.name, color: TAG_COLORS[i % TAG_COLORS.length]!, folderId: folder.id,
      ...slot(i), ...BUTTON_SIZE, hotkey: i < 9 ? String(i + 1) : "", lead: 0, lag: 0,
    })),
    panel: { x: -1, y: -1, width: GAP + COLUMNS * (BUTTON_SIZE.w + GAP), height: 34 + GAP + Math.max(2, Math.ceil(folders.length / COLUMNS)) * (BUTTON_SIZE.h + GAP) },
    collapsed: false,
  };
}

/** A new button in the first free grid slot. */
export function addButton(board: TagBoard, button: { id: string; label: string; folderId: string }): TagBoard {
  let index = 0;
  const taken = (at: { x: number; y: number }) => board.buttons.some((b) => Math.abs(b.x - at.x) < BUTTON_SIZE.w && Math.abs(b.y - at.y) < BUTTON_SIZE.h);
  while (taken(slot(index)) && index < 200) index += 1;
  const used = new Set(board.buttons.map((b) => b.hotkey));
  const hotkey = ["1", "2", "3", "4", "5", "6", "7", "8", "9"].find((k) => !used.has(k)) ?? "";
  const at = slot(index);
  const created: TagButton = { ...button, color: TAG_COLORS[board.buttons.length % TAG_COLORS.length]!, ...at, ...BUTTON_SIZE, hotkey, lead: 0, lag: 0 };
  const height = Math.max(board.panel.height, 34 + at.y + BUTTON_SIZE.h + GAP);
  return { ...board, buttons: [...board.buttons, created], panel: { ...board.panel, height } };
}

export function patchButton(board: TagBoard, id: string, patch: Partial<Omit<TagButton, "id">>): TagBoard {
  return {
    ...board,
    buttons: board.buttons.map((b) => {
      if (b.id !== id) return b;
      const next = { ...b, ...patch };
      return { ...next, w: Math.max(64, next.w), h: Math.max(30, next.h), x: Math.max(0, next.x), y: Math.max(0, next.y), lead: Math.max(0, next.lead), lag: Math.max(0, next.lag), hotkey: next.hotkey.slice(0, 1).toLowerCase() };
    }),
  };
}

export function removeButton(board: TagBoard, id: string): TagBoard {
  return { ...board, buttons: board.buttons.filter((b) => b.id !== id) };
}

export function buttonForKey(board: TagBoard, key: string): TagButton | null {
  const wanted = key.toLowerCase();
  return wanted.length === 1 ? board.buttons.find((b) => b.hotkey === wanted) ?? null : null;
}

/** Starts recording this button's event at the playhead. */
export function startTag(button: TagButton, time: number): ActiveTag {
  return { buttonId: button.id, start: Math.max(0, time - button.lead), pressedAt: time };
}

/** The clip range of a finished event; null when it is too short to be a clip. */
export function finishTag(tag: ActiveTag, button: TagButton, time: number, duration: number): { start: number; end: number } | null {
  const end = Math.min(duration, Math.max(time, tag.pressedAt) + button.lag);
  const start = Math.min(tag.start, end);
  return end - start >= MIN_TAG_SECONDS ? { start, end } : null;
}

/** Reads a saved board; anything invalid falls back to the default layout. */
export function restoreBoard(raw: string | null, folders: readonly ClipFolder[]): TagBoard {
  const fallback = defaultBoard(folders);
  if (!raw) return fallback;
  try {
    const data = JSON.parse(raw) as Partial<TagBoard>;
    const number = (value: unknown) => typeof value === "number" && Number.isFinite(value);
    const buttons = (Array.isArray(data.buttons) ? data.buttons : []).filter((b): b is TagButton =>
      !!b && typeof b.id === "string" && typeof b.label === "string" && typeof b.color === "string" && typeof b.folderId === "string" &&
      typeof b.hotkey === "string" && [b.x, b.y, b.w, b.h, b.lead, b.lag].every(number));
    const panel = data.panel && [data.panel.x, data.panel.y, data.panel.width, data.panel.height].every(number) ? data.panel : fallback.panel;
    return { buttons, panel, collapsed: data.collapsed === true };
  } catch {
    return fallback;
  }
}
