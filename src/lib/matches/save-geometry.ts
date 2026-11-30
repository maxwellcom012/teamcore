import { EVENT_DEF_MAP } from "./event-schema";
import { calculateShotXG, type ShotInput } from "@/lib/analytics/xg/model";

export const SAVE_GEOMETRY_VERSION = "shot-origin-and-save:v1";
export const isKeeperSave = (type: string) => type === "save" || type === "penalty_save";

export function hasSaveShotOrigin(metadata: unknown): boolean {
  return !!metadata && typeof metadata === "object" &&
    "save_geometry" in metadata && metadata.save_geometry === SAVE_GEOMETRY_VERSION;
}

/** Legacy save start points remain keeper locations until explicitly re-tagged. */
export function taggingEventDef(type: string, shotOriginConfirmed?: boolean) {
  const def = EVENT_DEF_MAP[type];
  if (!def || !isKeeperSave(type)) return def;
  return { ...def, needsStart: type === "save", needsEnd: shotOriginConfirmed === true };
}

export function saveGeometryMetadata(type: string, confirmed?: boolean) {
  return isKeeperSave(type) && confirmed === true
    ? { save_geometry: SAVE_GEOMETRY_VERSION }
    : {};
}

/** Already oriented to our attack-right contract. No goal-placement requirement. */
export function facedSaveXG(event: ShotInput & { metadata?: unknown }) {
  if (!isKeeperSave(event.event_type)) return null;
  if (event.event_type !== "penalty_save" && !hasSaveShotOrigin(event.metadata)) return null;
  return calculateShotXG({
    ...event,
    event_type: event.event_type === "penalty_save" ? "penalty" : "shot",
    x_start: event.x_start == null ? null : 100 - event.x_start,
    y_start: event.y_start == null ? null : 100 - event.y_start,
  }).xg;
}