import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { DropPlace } from "../services/export/clip-library";

/**
 * Dragging clips with the pointer, not the browser's drag-and-drop: inside the
 * desktop window the system owns file drops, so browser drags never arrive.
 *
 * A place to drop is any element marked `data-drop-clip` (with `data-drop-axis`
 * "x" for a row of clips, "y" for a list) or `data-drop-folder`.
 */
const DISTANCE = 6;

/** Which side of a clip the pointer is on: past its middle means after it. */
export function dropSide(rect: { left: number; top: number; width: number; height: number }, x: number, y: number, axis: "x" | "y"): boolean {
  return axis === "x" ? x > rect.left + rect.width / 2 : y > rect.top + rect.height / 2;
}

function placeAt(x: number, y: number, dragged: string): { element: HTMLElement; place: DropPlace } | null {
  const element = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>("[data-drop-clip],[data-drop-folder]");
  if (!element) return null;
  const clipId = element.dataset["dropClip"];
  if (clipId != null) {
    if (clipId === dragged) return null;
    return { element, place: { clipId, after: dropSide(element.getBoundingClientRect(), x, y, element.dataset["dropAxis"] === "x" ? "x" : "y") } };
  }
  return { element, place: { folderId: element.dataset["dropFolder"]!, after: true } };
}

const MARKS = ["drop-before", "drop-after", "drop-into"];

export function useClipDrag(onDrop: (id: string, place: DropPlace, from: HTMLElement) => void, disabled: boolean) {
  const [ghost, setGhost] = useState<{ label: string; x: number; y: number } | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;

  /** Pointer-down handler for a clip's row; a plain click still reaches the row's buttons. */
  const begin = useCallback((id: string, label: string) => (event: ReactPointerEvent<HTMLElement>) => {
    if (disabled || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("input, textarea, select, [data-no-drag]")) return;
    const origin = event.currentTarget;
    const from = { x: event.clientX, y: event.clientY };
    let active = false;
    let marked: HTMLElement | null = null;
    const unmark = () => { marked?.classList.remove(...MARKS); marked = null; };
    const move = (e: PointerEvent) => {
      if (!active) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < DISTANCE) return;
        active = true;
        document.body.classList.add("dragging-clip");
        origin.classList.add("drag-source");
      }
      setGhost({ label, x: e.clientX, y: e.clientY });
      const hit = placeAt(e.clientX, e.clientY, id);
      unmark();
      if (hit) { marked = hit.element; marked.classList.add(hit.place.clipId == null ? "drop-into" : hit.place.after ? "drop-after" : "drop-before"); }
    };
    const stop = (e: PointerEvent, drop: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      unmark();
      origin.classList.remove("drag-source");
      document.body.classList.remove("dragging-clip");
      setGhost(null);
      if (!active) return;
      // The release that ends a drag must not also press the button under it.
      const swallow = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      const hit = drop ? placeAt(e.clientX, e.clientY, id) : null;
      if (hit) dropRef.current(id, hit.place, hit.element);
    };
    const up = (e: PointerEvent) => stop(e, true);
    const cancel = (e: PointerEvent) => stop(e, false);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && active) { e.preventDefault(); e.stopImmediatePropagation(); stop(new PointerEvent("pointercancel"), false); } };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
  }, [disabled]);

  const layer: ReactNode = ghost
    ? createPortal(<div className="clip-ghost" style={{ left: ghost.x + 12, top: ghost.y + 10 }} aria-hidden="true">{ghost.label}</div>, document.fullscreenElement ?? document.body)
    : null;
  return { begin, layer, dragging: ghost != null };
}
