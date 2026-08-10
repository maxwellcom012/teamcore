// Small pitch panel showing ONE player's own actions, rendered through the
// real map pipeline (same stage, same layers, same theme) so it matches the
// big board and the PDF. Presentation only — events are already filtered.

import { forwardRef, useEffect, useMemo } from "react";
import { MapStage } from "../map-engine/map-stage";
import { MapViewportProvider, useMapViewport } from "../map-engine/map-viewport";
import { frameOf } from "../map-engine/pitch-frames";
import { getMap } from "../map-engine/map-registry";
import type { MapDefinition } from "../map-engine/map-types";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

/** Maps offered as the per-player mini view, in order. */
export const PLAYER_MINI_MAP_IDS = [
  "pass-map",
  "shot-map",
  "defensive-actions-map",
  "heat-map",
] as const;

export type PlayerMiniMapId = (typeof PLAYER_MINI_MAP_IDS)[number];

export function playerMiniMapDef(id: string): MapDefinition | undefined {
  return getMap(id);
}

const EMPTY_SET = new Set<string>();
const noop = () => {};

export interface PlayerMiniMapProps {
  def: MapDefinition;
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
}

export function PlayerMiniMap(props: PlayerMiniMapProps) {
  return (
    <MapViewportProvider>
      <PlayerMiniStage {...props} />
    </MapViewportProvider>
  );
}

/** Same stage, but the caller owns the viewport provider and the svg ref. */
export const PlayerMiniStage = forwardRef<SVGSVGElement, PlayerMiniMapProps>(
  function PlayerMiniStage({ def, events, roster }, ref) {
    const { setBase } = useMapViewport();
    const frame = useMemo(() => frameOf(def.frame), [def.frame]);
    useEffect(() => {
      setBase(frame.rect);
    }, [frame, setBase]);

    const scoped = useMemo(
      () =>
        events.filter((e) => {
          if (def.eventTypes.length > 0 && !def.eventTypes.includes(e.event_type as never))
            return false;
          return def.filter ? def.filter(e) : true;
        }),
      [events, def],
    );

    return (
      <MapStage
        ref={ref}
        map={def}
        events={scoped}
        roster={roster}
        hoveredId={null}
        selectedIds={EMPTY_SET}
        bookmarkedIds={EMPTY_SET}
        onHover={noop}
        onSelect={noop}
      />
    );
  },
);
