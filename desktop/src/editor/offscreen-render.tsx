import { createRef } from "react";
import { createRoot } from "react-dom/client";
import { Layer, Stage } from "react-konva";
import type Konva from "konva";
import type { Annotation, PitchCalibration } from "../core/contracts/telestration-engine";
import { pitchViews, viewFor } from "./pitch-calibration";
import { entrancePhase } from "./presentation";
import { AnnotationNode } from "./editor-stage";

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Draws annotations to a transparent PNG without touching the editor on
 * screen. `reference` is the size the drawings were made at (stroke widths are
 * in those pixels); `picture` is the size of the PNG.
 */
export async function renderAnnotationsPng(
  annotations: readonly Annotation[],
  reference: { width: number; height: number },
  picture: { width: number; height: number },
  clock?: { time: number; fps: number },
  calibrations?: readonly PitchCalibration[],
): Promise<Uint8Array> {
  const views = pitchViews(calibrations);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;pointer-events:none;";
  document.body.appendChild(host);
  const root = createRoot(host);
  const stageRef = createRef<Konva.Stage>();
  try {
    root.render(
      <Stage ref={stageRef} width={reference.width} height={reference.height} listening={false}>
        <Layer listening={false}>
          {annotations.map((a) => (
            <AnnotationNode key={a.id} a={a} W={reference.width} H={reference.height} selected={false} draggable={false} view={viewFor(a, views)} phase={clock ? entrancePhase(a, clock.time, clock.fps) : 1} />
          ))}
        </Layer>
      </Stage>,
    );
    // Timers, not animation frames: the export keeps going when the window is in the background.
    for (let tries = 0; tries < 100; tries += 1) {
      await pause(15);
      const layer = stageRef.current?.getLayers()[0];
      if (layer && layer.getChildren().length >= annotations.length) break;
    }
    const stage = stageRef.current;
    if (!stage) throw new Error("The drawings could not be prepared for export.");
    stage.draw();
    const drawn = stage.toCanvas({ pixelRatio: picture.width / reference.width });
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext("2d")!.drawImage(drawn, 0, 0, picture.width, picture.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The drawings could not be prepared for export.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    root.unmount();
    host.remove();
  }
}
