// Off-screen renderer for the per-player pages of the match PDF report.
// Mounts each selected player's match radar and his personal action map
// through the real components, then rasterizes both so the printed pages
// match the Players board on screen.

import { useEffect, useRef } from "react";
import { RadarChart } from "@/components/radar/radar-chart";
import type { RadarInput } from "@/lib/radar";
import { PlayerMiniStage } from "../players/player-mini-map";
import { MapViewportProvider } from "../map-engine/map-viewport";
import { rasterizeStage } from "../map-engine/rasterize-stage";
import { rasterizeSvg } from "../map-engine/rasterize-svg";
import type { MapDefinition } from "../map-engine/map-types";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { MatchPlayerSummary } from "@/lib/match-player-stats";

export interface PlayerCaptureItem {
  player: MatchPlayerSummary;
  radar: RadarInput;
  axisIds: string[];
  events: OverlayEvent[];
}

export interface CapturedPlayer extends PlayerCaptureItem {
  radarImage: { dataUrl: string; width: number; height: number } | null;
  mapImage: { dataUrl: string; width: number; height: number } | null;
}

export function PlayerCapture({
  items,
  mapDef,
  roster,
  onDone,
}: {
  items: PlayerCaptureItem[];
  mapDef: MapDefinition;
  roster: Map<string, RosterPlayer>;
  onDone: (out: CapturedPlayer[]) => void;
}) {
  const radarRefs = useRef(new Map<string, HTMLDivElement | null>());
  const mapRefs = useRef(new Map<string, SVGSVGElement | null>());
  const fired = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await document.fonts?.ready;
      } catch {
        /* best effort */
      }
      await new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      );
      await new Promise((r) => setTimeout(r, 90));

      const out: CapturedPlayer[] = [];
      for (const item of items) {
        const key = item.player.playerId;
        let radarImage: CapturedPlayer["radarImage"] = null;
        let mapImage: CapturedPlayer["mapImage"] = null;
        const radarSvg = radarRefs.current.get(key)?.querySelector("svg");
        if (radarSvg) {
          try {
            radarImage = await rasterizeSvg(radarSvg as SVGSVGElement, {
              scale: 2,
              minWidth: 760,
            });
          } catch {
            /* a broken radar must not sink the report */
          }
        }
        const mapSvg = mapRefs.current.get(key);
        if (mapSvg) {
          try {
            mapImage = await rasterizeStage(mapSvg, {
              scale: 2,
              format: "jpeg",
              quality: 0.92,
            });
          } catch {
            /* ignore */
          }
        }
        out.push({ ...item, radarImage, mapImage });
      }
      if (!cancelled && !fired.current) {
        fired.current = true;
        onDoneRef.current(out);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Mount-only capture pass — items are frozen by the dialog before mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed top-0 -z-10" style={{ left: -20000 }}>
      {items.map((item) => (
        <div key={item.player.playerId} className="dark" style={{ width: 1100 }}>
          <div
            ref={(el) => {
              radarRefs.current.set(item.player.playerId, el);
            }}
            style={{ width: 520 }}
          >
            <RadarChart input={item.radar} axisIds={item.axisIds} mode="raw" size={420} />
          </div>
          <MapViewportProvider>
            <div style={{ width: 1100 }}>
              <PlayerMiniStage
                ref={(el) => {
                  mapRefs.current.set(item.player.playerId, el);
                }}
                def={mapDef}
                events={item.events}
                roster={roster}
              />
            </div>
          </MapViewportProvider>
        </div>
      ))}
    </div>
  );
}
