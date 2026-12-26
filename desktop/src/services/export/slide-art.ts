import type { SlideCard } from "./sequence";

/**
 * Title cards and clip-name captions for the exported video, painted on a
 * canvas on this computer. No footage is involved.
 */

const ACCENT = "#f59e0b";
const ACCENT_2 = "#8b5cf6";
const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

async function pngOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The title picture could not be prepared for export.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Largest font size (px) at which the text fits the width. */
function fitFont(c: CanvasRenderingContext2D, text: string, weight: number, size: number, width: number): number {
  let px = size;
  for (; px > 12; px -= 2) {
    c.font = `${weight} ${px}px ${FONT}`;
    if (c.measureText(text).width <= width) break;
  }
  return px;
}

/** The program's temporary mark: TC on a rounded tile. */
export function paintMark(c: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const fill = c.createLinearGradient(x, y, x + size, y + size);
  fill.addColorStop(0, ACCENT);
  fill.addColorStop(1, ACCENT_2);
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, size, size, size * 0.26);
  c.fill();
  c.fillStyle = "#0b1020";
  c.font = `800 ${size * 0.46}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("TC", x + size / 2, y + size / 2 + size * 0.03);
}

export function paintSlide(canvas: HTMLCanvasElement, slide: SlideCard): void {
  const c = canvas.getContext("2d");
  if (!c) return;
  const W = canvas.width, H = canvas.height, u = H / 1080;
  const back = c.createLinearGradient(0, 0, W, H);
  back.addColorStop(0, "#0d1326");
  back.addColorStop(1, "#070a14");
  c.fillStyle = back;
  c.fillRect(0, 0, W, H);
  for (const [x, y, r, color] of [[W * 0.14, H * 0.1, H * 0.9, "rgba(139,92,246,0.20)"], [W * 0.92, H * 0.95, H * 0.8, "rgba(245,158,11,0.16)"]] as const) {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
  }
  paintMark(c, 96 * u, 84 * u, 84 * u);
  const title = slide.title.trim() || "Title";
  const subtitle = slide.subtitle.trim();
  const size = fitFont(c, title.toUpperCase(), 800, 132 * u, W * 0.8);
  const middle = H * (subtitle ? 0.47 : 0.5);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#f8fafc";
  c.font = `800 ${size}px ${FONT}`;
  c.fillText(title.toUpperCase(), W / 2, middle);
  const bar = c.createLinearGradient(W / 2 - 150 * u, 0, W / 2 + 150 * u, 0);
  bar.addColorStop(0, ACCENT);
  bar.addColorStop(1, ACCENT_2);
  c.fillStyle = bar;
  c.beginPath();
  c.roundRect(W / 2 - 150 * u, middle + size * 0.62, 300 * u, 8 * u, 4 * u);
  c.fill();
  if (subtitle) {
    c.fillStyle = "#aab4cf";
    c.font = `500 ${fitFont(c, subtitle, 500, 46 * u, W * 0.76)}px ${FONT}`;
    c.fillText(subtitle, W / 2, middle + size * 0.62 + 78 * u);
  }
}

export async function renderSlidePng(slide: SlideCard, frame: { width: number; height: number }): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  paintSlide(canvas, slide);
  const bytes = await pngOf(canvas);
  canvas.width = 0; canvas.height = 0;
  return bytes;
}

/** A clip's name on a dark plate with an accent edge, bottom left of the picture. */
export async function renderCaptionPng(text: string, picture: { width: number; height: number }): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = picture.width;
  canvas.height = picture.height;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("The caption could not be prepared for export.");
  const u = picture.height / 1080;
  const label = text.toUpperCase();
  const size = fitFont(c, label, 800, 46 * u, picture.width * 0.6);
  c.font = `800 ${size}px ${FONT}`;
  const width = c.measureText(label).width + 64 * u, height = size * 1.75;
  const x = 64 * u, y = picture.height - 96 * u - height;
  c.shadowColor = "rgba(0,0,0,0.45)";
  c.shadowBlur = 24 * u;
  c.shadowOffsetY = 8 * u;
  c.fillStyle = "rgba(9,13,26,0.86)";
  c.beginPath();
  c.roundRect(x, y, width, height, 10 * u);
  c.fill();
  c.shadowColor = "transparent";
  const edge = c.createLinearGradient(0, y, 0, y + height);
  edge.addColorStop(0, ACCENT);
  edge.addColorStop(1, ACCENT_2);
  c.fillStyle = edge;
  c.beginPath();
  c.roundRect(x, y, 10 * u, height, [10 * u, 0, 0, 10 * u]);
  c.fill();
  c.fillStyle = "#ffffff";
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.fillText(label, x + 36 * u, y + height / 2 + size * 0.04);
  const bytes = await pngOf(canvas);
  canvas.width = 0; canvas.height = 0;
  return bytes;
}
