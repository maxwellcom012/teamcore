import { createRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Layer, Stage } from "react-konva";
import type Konva from "konva";
import type { Annotation, PitchCalibration } from "../core/contracts/telestration-engine";
import { pitchViews, viewFor } from "./pitch-calibration";
import { entrancePhase } from "./presentation";
import { AnnotationNode } from "./editor-stage";
import { StageDim } from "./broadcast-shapes";
import { dimSources, groundItems, topItems, type RenderItem } from "./materials";
import { posed } from "./timing";
import { poseAt } from "./motion";

/** Moment a picture is drawn for: presentation time, and the video frame followed graphics are placed at. */
export interface RenderClock { readonly time: number; readonly fps: number; readonly frame?: number }

/** One offscreen drawing surface for the whole short motion cycle; never touches or seeks the editor's video. */
export async function renderAnnotationsFrames(
  annotations: readonly Annotation[], reference: { width: number; height: number }, picture: { width: number; height: number },
  clocks: readonly (RenderClock | undefined)[],
  receive: (bytes: Uint8Array, index: number) => Promise<void>,
  calibrations?: readonly PitchCalibration[], pass?: "ground" | "top",
): Promise<void> {
  const views = pitchViews(calibrations);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;pointer-events:none;";
  document.body.appendChild(host);
  const root = createRoot(host);
  const stageRef = createRef<Konva.Stage>();
  const canvas = document.createElement("canvas");
  canvas.width = picture.width; canvas.height = picture.height;
  try {
    for (const [index, clock] of clocks.entries()) {
      const placed = clock?.frame == null ? annotations : annotations.map(a => posed(a, clock.frame!));
      const under = pass === "top" ? [] : groundItems(placed);
      const over = pass === "ground" ? [] : topItems(placed);
      // Same rule as the editor: animation data decides the pose; older graphics keep their timed entrance.
      const poseOf = (a: Annotation) => clock ? poseAt(a,clock.time,clock.fps) : null;
      const phaseOf = (a: Annotation) => { const pose = poseOf(a); return pose ? pose.progress * (pose.visible ? 1 : 0) : clock ? entrancePhase(a,clock.time,clock.fps) : 1; };
      const dims = pass === "ground" ? [] : dimSources(placed).map(a => ({ a,phase:phaseOf(a) * (poseOf(a)?.opacity ?? 1),pose:poseOf(a),view:viewFor(a,views) }));
      const node = ({ a, part }: RenderItem) => <AnnotationNode key={`${a.id}:${part}`} a={a} part={part} W={reference.width} H={reference.height} selected={false} draggable={false} view={viewFor(a,views)} phase={phaseOf(a)} pose={poseOf(a)} time={clock?.time} />;
      flushSync(() => root.render(<Stage ref={stageRef} width={reference.width} height={reference.height} listening={false}><Layer listening={false}>{under.map(node)}{dims.length > 0 && <StageDim sources={dims} W={reference.width} H={reference.height} />}{over.map(node)}</Layer></Stage>));
      const stage = stageRef.current;
      if (!stage) throw new Error("The drawings could not be prepared for export.");
      stage.draw();
      const drawn = stage.toCanvas({ pixelRatio: picture.width/reference.width });
      const context = canvas.getContext("2d")!;
      context.clearRect(0,0,picture.width,picture.height);
      context.drawImage(drawn,0,0,picture.width,picture.height);
      drawn.width = 0; drawn.height = 0;
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,"image/png"));
      if (!blob) throw new Error("The drawings could not be prepared for export.");
      await receive(new Uint8Array(await blob.arrayBuffer()),index);
    }
  } finally { root.unmount(); host.remove(); canvas.width = 0; canvas.height = 0; }
}

/** A still graphic, same materials as preview and the animated local export. */
export async function renderAnnotationsPng(
  annotations: readonly Annotation[], reference: { width: number; height: number }, picture: { width: number; height: number },
  clock?: RenderClock, calibrations?: readonly PitchCalibration[], pass?: "ground" | "top",
): Promise<Uint8Array> {
  let bytes: Uint8Array = new Uint8Array();
  await renderAnnotationsFrames(annotations,reference,picture,[clock],async b => { bytes = b; },calibrations,pass);
  return bytes;
}
