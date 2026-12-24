import { createAnnotation, DEFAULT_STYLE } from "./editor/tools";
import { renderAnnotationsPng } from "./editor/offscreen-render";
import type { Annotation } from "./core/contracts/telestration-engine";

const ctx = (stroke: string, extra = {}) => ({ style: { ...DEFAULT_STYLE, stroke, ...extra }, frame: 0, count: 0 });
const list: Annotation[] = [
  createAnnotation("formation", [{ x: 0.341, y: 0.437 }, { x: 0.725, y: 0.507 }, { x: 0.742, y: 0.685 }], ctx("#38bdf8", { strokeWidth: 3 }))!,
  createAnnotation("neon_ring", [{ x: 0.02, y: 0.5 }, { x: 0.105, y: 0.555 }], ctx("#f87171"))!,
  createAnnotation("neon_ring", [{ x: 0.3, y: 0.415 }, { x: 0.385, y: 0.46 }], ctx("#c084fc", { segments: 3, gap: 0.15, innerRing: true }))!,
  createAnnotation("spotlight", [{ x: 0.675, y: 0.1 }, { x: 0.775, y: 0.563 }], ctx("#ffffff"))!,
  createAnnotation("player_marker", [{ x: 0.742, y: 0.685 }], ctx("#ffd400"))!,
];
const f = list[0]!;
if (f.kind === "formation") list[0] = { ...f, playerLabels: ["GK", "CB", "11 WINGER"], edgeLabels: ["", "COVER"] };
const frame = Number(new URLSearchParams(location.search).get("t") ?? "9");
const only = new URLSearchParams(location.search).get("only");
const shown = only ? list.filter((a) => only.split(",").includes(a.kind)) : list;
async function run() {
  const bg = new Image();
  bg.src = "/_harness.jpg";
  await bg.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1920; canvas.height = 1080;
  const c = canvas.getContext("2d")!;
  c.drawImage(bg, 0, 0);
  for (const pass of ["ground", "top"] as const) {
    const png = await renderAnnotationsPng(shown, { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { time: frame, fps: 25 }, undefined, pass);
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
    await img.decode();
    c.drawImage(img, 0, 0);
  }
  canvas.style.width = "100%";
  canvas.id = "done";
  document.getElementById("out")!.appendChild(canvas);
}
run().catch((e) => { document.body.textContent = String(e?.stack ?? e); });
