// Football visualization primitives — presentation only.
// Layers must be rendered as children of <FootballPitch /> to share its viewBox.
export {
  PITCH_WIDTH,
  PITCH_HEIGHT,
  toPitchX,
  toPitchY,
} from "./pitch-geometry";
export type { NormalizedPoint } from "./pitch-geometry";
export { FootballPitch } from "./FootballPitch";
export type { FootballPitchProps } from "./FootballPitch";
export { HeatmapLayer } from "./HeatmapLayer";
export type { HeatmapCell, HeatmapLayerProps } from "./HeatmapLayer";
export { PassMapLayer } from "./PassMapLayer";
export type { PassSegment, PassMapLayerProps } from "./PassMapLayer";
export { PassNetworkLayer } from "./PassNetworkLayer";
export type {
  PassNetworkNode,
  PassNetworkEdge,
  PassNetworkLayerProps,
} from "./PassNetworkLayer";
export { ShotMapLayer } from "./ShotMapLayer";
export type {
  ShotOutcome,
  ShotMarker,
  ShotMapLayerProps,
} from "./ShotMapLayer";
export { EventLayer } from "./EventLayer";
export type { PitchEvent, EventLayerProps } from "./EventLayer";
export { ZoneOverlay } from "./ZoneOverlay";
export type { PitchZone, ZoneOverlayProps } from "./ZoneOverlay";
export { PlayerPositionLayer } from "./PlayerPositionLayer";
export type {
  PlayerMarker,
  PlayerPositionLayerProps,
} from "./PlayerPositionLayer";
export { PitchLegend } from "./PitchLegend";
export type { PitchLegendItem, PitchLegendProps } from "./PitchLegend";
