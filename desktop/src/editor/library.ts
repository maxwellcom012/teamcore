import type { Annotation, AnnotationLayer, AnnotationStyle } from "../core/contracts/telestration-engine";
import { builtInPreset, motionFromPreset } from "../core/motion/presets";
import type { ToolId } from "./tools";

/**
 * The annotation library: every entry is a design defined by the program —
 * which drawing tool makes it, its look, and the animation preset it starts
 * with. Nothing here is generated; the analyst picks an entry, draws it and
 * can then change any property.
 */
export type LibraryCategory = "Player highlighting" | "Arrows & direction" | "Lines & connections" | "Areas & zones" | "Text & information" | "Tactical movement";
export const LIBRARY_CATEGORIES: readonly LibraryCategory[] = ["Player highlighting", "Arrows & direction", "Lines & connections", "Areas & zones", "Text & information", "Tactical movement"];

export interface LibraryItem {
  readonly id: string;
  readonly category: LibraryCategory;
  readonly label: string;
  readonly hint: string;
  readonly tool: ToolId;
  /** Look of the new graphic, on top of the current colour and thickness. */
  readonly style?: Partial<AnnotationStyle>;
  readonly layer?: AnnotationLayer;
  readonly text?: string;
  readonly closed?: boolean;
  readonly constrainCircle?: boolean;
  /** Built-in animation preset the graphic starts with. */
  readonly presetId?: string;
}

const still = { live: false, motionSeconds: 0 } as const;
const item = (id: string, category: LibraryCategory, label: string, tool: ToolId, hint: string, extra: Partial<Omit<LibraryItem, "id" | "category" | "label" | "tool" | "hint">> = {}): LibraryItem => ({ id, category, label, tool, hint, ...extra });

export const ANNOTATION_LIBRARY: readonly LibraryItem[] = [
  // A — Player highlighting
  item("static-ring", "Player highlighting", "Static ring", "ring", "Solid ring on the grass, no motion.", { style: { ...still, segments: 1, gap: 0, innerRing: false } }),
  item("animated-ring", "Player highlighting", "Animated ring", "neon_ring", "Segmented ring that turns; arrives with Player focus.", { style: { live: true, motionSeconds: 0, segments: 8, gap: 0.28 }, presetId: "ring-focus" }),
  item("double-ring", "Player highlighting", "Double ring", "ring", "Ring with a thin second ring inside.", { style: { ...still, segments: 1, gap: 0, innerRing: true } }),
  item("pulse-ring", "Player highlighting", "Pulse ring", "ring", "Solid ring that breathes in and out.", { style: { ...still, segments: 1, gap: 0, innerRing: false }, presetId: "ring-pulse" }),
  item("player-spotlight", "Player highlighting", "Player spotlight", "spotlight", "Column of light that darkens the rest of the picture.", { style: { live: false, motionSeconds: 0 }, presetId: "ring-smooth-reveal" }),
  item("highlight-circle", "Player highlighting", "Highlight circle", "ellipse", "Drag to draw a perfect circle.", { constrainCircle: true, style: { ...still, fillOpacity: 0.28, dash: "solid" }, presetId: "ring-fade-in" }),
  item("highlight-ellipse", "Player highlighting", "Highlight ellipse", "ellipse", "Outlined ellipse with a light fill.", { style: { ...still, fillOpacity: 0.12, dash: "solid" }, presetId: "ring-scale-emphasis" }),
  item("numbered-marker", "Player highlighting", "Numbered player marker", "player_marker", "Ring, stem and a number card above the player.", { style: { live: false, motionSeconds: 0 }, text: "10", presetId: "ring-focus" }),
  // B — Arrows and direction
  item("straight-arrow", "Arrows & direction", "Straight arrow", "arrow", "Solid arrow, one head.", { style: { ...still, dash: "solid", arrowHeads: "end" } }),
  item("curved-arrow", "Arrows & direction", "Curved arrow", "curved_arrow", "Bézier arrow with two editable control points.", { style: { ...still, dash: "solid", arrowHeads: "end" } }),
  item("double-arrow", "Arrows & direction", "Double-headed arrow", "arrow", "Head at both ends.", { style: { ...still, dash: "solid", arrowHeads: "both" } }),
  item("direction-arrow", "Arrows & direction", "Direction arrow", "ribbon_arrow", "Wide broadcast arrow on the grass.", { style: { live: false, motionSeconds: 0 }, presetId: "arrow-direction-reveal" }),
  item("movement-arrow", "Arrows & direction", "Movement arrow", "arrow_3d", "Thick ground arrow with depth.", { style: { live: false, motionSeconds: 0 }, presetId: "arrow-direction-reveal" }),
  item("run-arrow", "Arrows & direction", "Run arrow", "chevron_arrow", "Chevrons along the run.", { style: { live: true, motionSeconds: 0 }, presetId: "arrow-running-route" }),
  item("passing-arrow", "Arrows & direction", "Passing arrow", "arrow", "Thin solid arrow for a pass.", { style: { ...still, dash: "solid", arrowHeads: "end", strokeWidth: 3 }, presetId: "arrow-passing" }),
  item("dashed-arrow", "Arrows & direction", "Dashed arrow", "dashed_arrow", "Dashed arrow for an off-the-ball movement.", { style: { ...still, dash: "dashed", arrowHeads: "end" } }),
  item("animated-arrow", "Arrows & direction", "Animated arrow", "arrow", "Arrow that nudges forward and back.", { style: { ...still, dash: "solid", arrowHeads: "end" }, presetId: "arrow-moving" }),
  item("draw-on-arrow", "Arrows & direction", "Draw-on arrow", "arrow", "Arrow that draws itself from start to tip.", { style: { ...still, dash: "solid", arrowHeads: "end" }, presetId: "arrow-draw-on" }),
  // C — Lines and tactical connections
  item("straight-line", "Lines & connections", "Straight line", "line", "Solid line.", { style: { ...still, dash: "solid" } }),
  item("dashed-line", "Lines & connections", "Dashed line", "line", "Dashed line.", { style: { ...still, dash: "dashed" } }),
  item("dotted-line", "Lines & connections", "Dotted line", "line", "Dotted line.", { style: { ...still, dash: "dotted" } }),
  item("curved-line", "Lines & connections", "Curved line", "curved_arrow", "Curve without a head.", { style: { ...still, dash: "solid", arrowHeads: "none" } }),
  item("connection-line", "Lines & connections", "Connection line", "measurement", "Link between two players with end ticks and an optional label.", {}),
  item("passing-lane", "Lines & connections", "Passing lane", "line", "Wide translucent lane.", { style: { ...still, dash: "solid", strokeWidth: 16, opacity: 0.35 }, presetId: "arrow-direction-reveal" }),
  item("defensive-line", "Lines & connections", "Defensive line", "formation", "Click each defender; the players are joined in order.", { style: { live: false, formationFill: false } }),
  item("offside-line", "Lines & connections", "Offside line", "line", "Thin white line; follows the pitch reading when one is set.", { style: { ...still, dash: "solid", strokeWidth: 3, stroke: "#ffffff" }, presetId: "arrow-draw-on" }),
  item("animated-path", "Lines & connections", "Animated path", "pen", "Freehand path that draws itself.", { presetId: "arrow-draw-on" }),
  // D — Areas and zones
  item("rectangle", "Areas & zones", "Rectangle", "rectangle", "Outlined rectangle with a light fill.", { style: { ...still, dash: "solid" } }),
  item("circle", "Areas & zones", "Circle", "ellipse", "Drag to draw a perfect circle.", { constrainCircle: true, style: { ...still, dash: "solid", fillOpacity: 0.2 } }),
  item("ellipse", "Areas & zones", "Ellipse", "ellipse", "Outlined ellipse.", { style: { ...still, dash: "solid", fillOpacity: 0.2 } }),
  item("polygon", "Areas & zones", "Polygon", "polygon", "Click the corners, double-click to finish.", { style: { ...still, dash: "solid" } }),
  item("highlight-zone", "Areas & zones", "Highlight zone", "polygon", "Strong fill that breathes.", { style: { ...still, dash: "solid", fillOpacity: 0.35 }, presetId: "area-highlight" }),
  item("pressing-zone", "Areas & zones", "Pressing zone", "polygon", "Red dashed zone that grows in.", { style: { ...still, dash: "dashed", fillOpacity: 0.22, stroke: "#f87171" }, presetId: "area-zone-reveal" }),
  item("defensive-zone", "Areas & zones", "Defensive zone", "rectangle", "Blue block that fades in.", { style: { ...still, dash: "solid", fillOpacity: 0.25, stroke: "#38bdf8" }, presetId: "area-fade-in" }),
  item("space-occupation", "Areas & zones", "Space occupation area", "ellipse", "Dashed ellipse with a faint fill.", { style: { ...still, dash: "dashed", fillOpacity: 0.12 }, presetId: "area-fade-in" }),
  item("overload-area", "Areas & zones", "Overload area", "zone_3d", "Zone with raised walls, pulsing twice.", { style: { live: false, motionSeconds: 0, stroke: "#fb923c" }, presetId: "area-space-emphasis" }),
  item("freeform-area", "Areas & zones", "Freeform area", "pen", "Trace a closed region by hand; its boundary and fill are editable.", { closed: true, style: { ...still, fillOpacity: 0.2, dash: "solid" }, presetId: "area-fade-in" }),
  item("player-outline", "Player highlighting", "Player outline", "pen", "Trace the player's outline manually; no automatic isolation or inferred shape.", { style: { ...still, strokeWidth: 3, dash: "solid", stroke: "#ffffff" }, presetId: "arrow-draw-on" }),
  // E — Text and information
  item("text-label", "Text & information", "Text label", "label", "Rounded label.", { text: "Label", style: { motionSeconds: 0 }, presetId: "text-fade-in" }),
  item("numbered-label", "Text & information", "Numbered label", "label", "Small label holding a step number.", { text: "1", style: { motionSeconds: 0 }, presetId: "text-number-reveal" }),
  item("player-number", "Text & information", "Player number", "player_tag", "Number and name tag above a player.", { text: "10 PLAYER", style: { motionSeconds: 0 }, presetId: "text-fade-in" }),
  item("tactical-description", "Text & information", "Tactical description", "text", "Outlined free text.", { text: "Description", style: { motionSeconds: 0 }, presetId: "text-slide-in" }),
  item("callout", "Text & information", "Callout", "label", "Label that arrives with an emphasis.", { text: "Pressing trigger", style: { motionSeconds: 0 }, presetId: "text-callout" }),
  item("caption", "Text & information", "Annotation caption", "label", "Label fixed to the screen, not the pitch.", { text: "Caption", layer: "screen", style: { motionSeconds: 0, fillOpacity: 0.9 }, presetId: "text-fade-in" }),
  // F — Tactical movement
  item("movement-path", "Tactical movement", "Player movement path", "curved_arrow", "Dashed curved arrow that draws along the movement.", { style: { ...still, dash: "dashed", arrowHeads: "end" }, presetId: "arrow-running-route" }),
  item("running-route", "Tactical movement", "Running route", "chevron_arrow", "Chevron run that draws on.", { style: { live: true, motionSeconds: 0 }, presetId: "arrow-draw-on" }),
  item("ball-path", "Tactical movement", "Ball movement path", "lofted_arrow", "Lofted ball with its shadow on the grass.", { style: { live: false, motionSeconds: 0 }, presetId: "arrow-draw-on" }),
  item("rotation", "Tactical movement", "Positional rotation", "curved_arrow", "Curved arrow with a head at both ends for two players swapping.", { style: { ...still, dash: "solid", arrowHeads: "both" }, presetId: "arrow-direction-reveal" }),
];

export const libraryItem = (id: string | null | undefined) => ANNOTATION_LIBRARY.find((entry) => entry.id === id) ?? null;

/** A freshly drawn graphic turned into the library entry: its look, name, text, layer and starting animation. */
export function applyLibraryItem<T extends Annotation>(made: T, entry: LibraryItem, count: number): T {
  const preset = builtInPreset(entry.presetId);
  const motion = preset ? motionFromPreset(preset) : undefined;
  const { calibrationId, ...withoutReading } = made;
  const base = entry.layer === "screen" ? withoutReading : made;
  void calibrationId;
  return {
    ...base,
    name: `${entry.label} ${count + 1}`,
    style: { ...made.style, ...entry.style },
    ...(entry.layer ? { layer: entry.layer } : {}),
    ...(entry.text != null && "text" in made ? { text: entry.text } : {}),
    ...(entry.closed && "points" in made ? { closed: true } : {}),
    ...(motion ? { motion } : {}),
  } as T;
}
