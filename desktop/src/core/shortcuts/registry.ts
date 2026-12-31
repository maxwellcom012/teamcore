import { TOOLS } from "../../editor/tools";

/**
 * The one catalogue of keyboard shortcuts: tooltips, the shortcut sheet, the
 * Settings Center list and conflict detection all read it, so what the
 * program says a key does cannot drift between screens.
 */
export type ShortcutGroup = "Playback" | "Clips & tagging" | "Drawing tools" | "Editing" | "Workspace";
export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = ["Playback", "Clips & tagging", "Editing", "Workspace", "Drawing tools"];
export interface Shortcut {
  readonly id: string;
  readonly group: ShortcutGroup;
  readonly label: string;
  /** What the user reads, e.g. "Shift + ←". */
  readonly keys: string;
  /** Normalized combinations for conflict checks, e.g. "shift+arrowleft". */
  readonly combos: readonly string[];
  /** Added in Phase 4 (documented so no established key changes silently). */
  readonly added?: true;
}
const one = (id: string, group: ShortcutGroup, label: string, keys: string, combos: readonly string[], added?: true): Shortcut => ({ id, group, label, keys, combos, ...(added ? { added } : {}) });

const FIXED: readonly Shortcut[] = [
  one("play", "Playback", "Play / pause", "Space", ["space"]),
  one("frame-back", "Playback", "Previous frame", "←", ["arrowleft"]),
  one("frame-forward", "Playback", "Next frame", "→", ["arrowright"]),
  one("jump-back", "Playback", "Jump back", "Shift + ←", ["shift+arrowleft"]),
  one("jump-forward", "Playback", "Jump forward", "Shift + →", ["shift+arrowright"]),
  one("slower", "Playback", "Slower playback", "<", ["<"], true),
  one("faster", "Playback", "Faster playback", ">", [">"], true),
  one("go-start", "Playback", "Go to start", "Home", ["home"], true),
  one("go-end", "Playback", "Go to end", "End", ["end"], true),
  one("freeze", "Playback", "Freeze this frame", "S", ["s"]),
  one("zoom", "Playback", "Zoom in / out", "+  −", ["+", "=", "-"]),
  one("zoom-reset", "Playback", "Reset zoom", "0", ["0"]),
  one("fullscreen", "Playback", "Full screen", "F", ["f"]),
  one("mark-in", "Clips & tagging", "Mark clip start", "[", ["["]),
  one("mark-out", "Clips & tagging", "Mark clip end", "]", ["]"]),
  one("tag-end", "Clips & tagging", "End running events", "Space", []),
  one("tag-discard", "Clips & tagging", "Discard running events", "Esc", []),
  one("tag-buttons", "Clips & tagging", "Press an event button", "Its own key (1–9 by default)", []),
  one("undo", "Editing", "Undo", "Ctrl + Z", ["ctrl+z"]),
  one("redo", "Editing", "Redo", "Ctrl + Y  ·  Ctrl + Shift + Z", ["ctrl+y", "ctrl+shift+z"]),
  one("duplicate", "Editing", "Duplicate graphic", "Ctrl + D", ["ctrl+d"]),
  one("copy-graphic", "Editing", "Copy selected graphics", "Ctrl + C", ["ctrl+c"], true),
  one("paste-graphic", "Editing", "Paste graphics at this frame", "Ctrl + V", ["ctrl+v"], true),
  one("group", "Editing", "Group selected graphics", "Ctrl + G", ["ctrl+g"], true),
  one("ungroup", "Editing", "Ungroup", "Ctrl + Shift + G", ["ctrl+shift+g"], true),
  one("preview-animation", "Editing", "Preview animation on the frozen frame", "Alt + P", ["alt+p"], true),
  one("select-all", "Editing", "Select every graphic", "Ctrl + A", ["ctrl+a"]),
  one("delete", "Editing", "Delete selected graphic", "Del  ·  Backspace", ["delete", "backspace"]),
  one("deselect", "Editing", "Deselect, back to Select tool", "Esc", ["escape"]),
  one("workspace", "Workspace", "Switch workspace", "Ctrl + 1 – 4", ["ctrl+1", "ctrl+2", "ctrl+3", "ctrl+4"], true),
  one("focus", "Workspace", "Focus on the video", "Shift + F", ["shift+f"], true),
  one("shortcuts", "Workspace", "Keyboard shortcuts", "?", ["?"], true),
  one("settings", "Workspace", "Settings Center", "Ctrl + ,", ["ctrl+,"], true),
  one("save", "Workspace", "Save workspace", "Ctrl + S", ["ctrl+s"], true),
  one("import", "Workspace", "Import videos", "Ctrl + I", ["ctrl+i"], true),
  one("timeline-marker", "Clips & tagging", "Add marker at playhead", "Ctrl + M", ["ctrl+m"], true),
  one("timeline-save-clip", "Clips & tagging", "Save clip from IN to OUT", "Ctrl + Enter", ["ctrl+enter"], true),
  one("timeline-playlist", "Clips & tagging", "Play active playlist", "Ctrl + Shift + Enter", ["ctrl+shift+enter"], true),
  one("timeline-prev-marker", "Clips & tagging", "Previous marker", "Alt + ←", ["alt+arrowleft"], true),
  one("timeline-next-marker", "Clips & tagging", "Next marker", "Alt + →", ["alt+arrowright"], true),
];

export function shortcutCatalogue(): readonly Shortcut[] {
  return [...FIXED, ...TOOLS.map(tool => one(`tool-${tool.id}`, "Drawing tools", tool.label, tool.key.toUpperCase(), [tool.key]))];
}
export function shortcutFor(id: string): string | null { return shortcutCatalogue().find(entry => entry.id === id)?.keys ?? null; }

/** A key event as a normalized combination; Ctrl and ⌘ are the same modifier. */
export function comboOf(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): string {
  const key = event.key === " " ? "space" : event.key.toLowerCase();
  const printable = key.length === 1 && !/[a-z0-9]/.test(key);
  return `${event.ctrlKey || event.metaKey ? "ctrl+" : ""}${event.altKey ? "alt+" : ""}${event.shiftKey && !printable ? "shift+" : ""}${key}`;
}

export interface ShortcutConflict { readonly combo: string; readonly labels: readonly string[]; }
/**
 * Keys claimed twice. Event-button keys are checked too: a button's key is
 * handled first, so it silently takes the key from a tool or player action.
 */
export function shortcutConflicts(catalogue: readonly Shortcut[], tagButtons: ReadonlyArray<{ readonly label: string; readonly hotkey: string }> = []): ShortcutConflict[] {
  const owners = new Map<string, string[]>();
  const claim = (combo: string, label: string) => { const list = owners.get(combo) ?? []; list.push(label); owners.set(combo, list); };
  for (const entry of catalogue) for (const combo of entry.combos) claim(combo, entry.label);
  for (const button of tagButtons) if (button.hotkey) claim(button.hotkey.toLowerCase() === " " ? "space" : button.hotkey.toLowerCase(), `Event button “${button.label}”`);
  return [...owners].filter(([, labels]) => labels.length > 1).map(([combo, labels]) => ({ combo, labels }));
}

/** True while the user is typing or operating a form control: single-key shortcuts must not run. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null;
  if (!el || typeof el.tagName !== "string") return false;
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable === true) return true;
  return typeof el.closest === "function" && el.closest('dialog, [role="dialog"], [role="alertdialog"]') != null;
}
