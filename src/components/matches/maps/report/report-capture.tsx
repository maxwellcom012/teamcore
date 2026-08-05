// Off-screen renderer for the match PDF report. Mounts every selected map
// through the real <MapStage> pipeline — same viewport base, same layers,
// same theme — then rasterizes each SVG via the shared rasterizer, so the
// PDF maps are pixel-faithful to what the analyst sees on screen.

import { useEffect, useRef } from "react";
import { MapStage } from "../map-engine/map-stage";
import { MapViewportProvider, useMapViewport } from "../map-engine/map-viewport";
import { frameOf } from "../map-engine/pitch-frames";
import { rasterizeStage, type RasterizedStage } from "../map-engine/rasterize-stage";
import type { MapDefinition } from "../map-engine/map-types";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export interface CaptureItem {
  def: MapDefinition;
  events: OverlayEvent[];
}

export interface CapturedMap extends CaptureItem {
  image: RasterizedStage;
}

const EMPTY_SET = new Set<string>();
const noop = () => {};

export function ReportCapture({
  items,
  roster,
  onDone,
}: {
  items: CaptureItem[];
  roster: Map<string, RosterPlayer>;
  onDone: (out: CapturedMap[]) => void;
}) {
  const refs = useRef(new Map<string, SVGSVGElement | null>());
  const fired = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await document.fonts?.ready;
      } catch {
        /* fonts are best-effort for the serialized SVG */
      }
      // Let every stage mount, run its setBase effect and paint.
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      await new Promise((r) => setTimeout(r, 80));

      const out: CapturedMap[] = [];
      for (const item of items) {
        const svg = refs.current.get(item.def.id);
        if (!svg) continue;
        try {
          const image = await rasterizeStage(svg, { scale: 2, format: "jpeg", quality: 0.93 });
          out.push({ ...item, image });
        } catch {
          /* a broken stage must not sink the whole report */
        }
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
    <div
      aria-hidden
      className="pointer-events-none fixed top-0 -z-10"
      style={{ left: -20000 }}
    >
      {items.map((item) => (
        <MapViewportProvider key={item.def.id}>
          <CaptureStage
            item={item}
            roster={roster}
            setRef={(el) => {
              refs.current.set(item.def.id, el);
            }}
          />
        </MapViewportProvider>
      ))}
    </div>
  );
}

function CaptureStage({
  item,
  roster,
  setRef,
}: {
  item: CaptureItem;
  roster: Map<string, RosterPlayer>;
  setRef: (el: SVGSVGElement | null) => void;
}) {
  const { setBase } = useMapViewport();
  const frame = frameOf(item.def.frame);
  useEffect(() => {
    setBase(frame.rect);
  }, [frame, setBase]);

  return (
    <div style={{ width: frame.portrait ? 520 : 1100 }}>
      <MapStage
        ref={setRef}
        map={item.def}
        events={item.events}
        roster={roster}
        hoveredId={null}
        selectedIds={EMPTY_SET}
        bookmarkedIds={EMPTY_SET}
        onHover={noop}
        onSelect={noop}
      />
    </div>
  );
}
