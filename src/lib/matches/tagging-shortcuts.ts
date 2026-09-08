// Tagging keyboard shortcuts — the guard, kept pure and testable.
//
// Space = play/pause, ArrowLeft = -5s, ArrowRight = +5s (see SEEK_STEP_MS).
// None of them may fire while the analyst is typing.

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as (HTMLElement & { tagName?: string }) | null;
  if (!el || typeof el.tagName !== "string") return false;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return true;
  if (el.isContentEditable) return true;
  return typeof el.closest === "function"
    ? !!el.closest("[contenteditable='true'],[role='textbox']")
    : false;
}

export type TaggingShortcut = "toggle-play" | "seek-back" | "seek-forward" | null;

/** Which video shortcut a key event maps to, or null when none applies. */
export function videoShortcutFor(e: {
  code?: string;
  key?: string;
  target?: EventTarget | null;
}): TaggingShortcut {
  if (isTypingTarget(e.target ?? null)) return null;
  if (e.code === "Space") return "toggle-play";
  if (e.key === "ArrowLeft") return "seek-back";
  if (e.key === "ArrowRight") return "seek-forward";
  return null;
}
