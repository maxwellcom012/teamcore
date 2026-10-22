// Rasterizes a live <MapStage> SVG so exports look exactly like the app.
// Two things make this faithful where a naive XMLSerializer copy is not:
//  1. The pitch theme CSS custom properties (--pitch-line, --pitch-surface…)
//     are resolved on the LIVE element and injected into the serialized
//     clone, because the clone no longer inherits the document stylesheet.
//  2. The stage backdrop (radial surface, technical grid, vignette) is
//     normally painted by the wrapping HTML, not the SVG — so it is
//     repainted on the canvas around the drawing.
// Used by the PNG download button and the match PDF report.

export interface RasterizedStage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface RasterizeOptions {
  /** Multiplier over the on-screen size. Default 2. */
  scale?: number;
  /** Default "png". Jpeg keeps multi-map PDFs small. */
  format?: "png" | "jpeg";
  /** Jpeg quality, default 0.93. */
  quality?: number;
}

const PITCH_VARS = [
  "--pitch-line",
  "--pitch-line-soft",
  "--pitch-surface",
  "--pitch-surface-2",
  "--pitch-ink",
] as const;

type PitchVar = (typeof PITCH_VARS)[number];

const FALLBACKS: Record<PitchVar, string> = {
  "--pitch-line": "oklch(0.97 0.005 250 / 0.42)",
  "--pitch-line-soft": "oklch(0.97 0.005 250 / 0.14)",
  "--pitch-surface": "oklch(0.15 0.018 250)",
  "--pitch-surface-2": "oklch(0.19 0.022 250)",
  "--pitch-ink": "oklch(0.97 0.01 175)",
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not rasterize the pitch"));
    img.src = src;
  });
}

export async function rasterizeStage(
  svg: SVGSVGElement,
  opts: RasterizeOptions = {},
): Promise<RasterizedStage> {
  const rect = svg.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) throw new Error("Stage is not rendered");

  const scale = opts.scale ?? 2;
  const format = opts.format ?? "png";

  // Resolve theme tokens on the live element.
  const css = getComputedStyle(svg);
  const vars: Record<PitchVar, string> = {} as Record<PitchVar, string>;
  for (const v of PITCH_VARS) vars[v] = css.getPropertyValue(v).trim() || FALLBACKS[v];
  const fgProbe = svg.querySelector(".fill-foreground");
  const foreground = (fgProbe ? getComputedStyle(fgProbe).fill : "") || css.color || "#e2e8f0";
  const fontFamily = getComputedStyle(document.body).fontFamily;

  const width = Math.max(900, Math.round(rect.width * scale));
  const height = Math.round((width * rect.height) / rect.width);

  const clone = svg.cloneNode(true) as SVGSVGElement;
  // Resolve every live paint before detaching: shared shot tokens and any
  // nested var() aliases must survive PNG/PDF export without the page CSS.
  const liveNodes = [svg, ...svg.querySelectorAll("*")];
  const clonedNodes = [clone, ...clone.querySelectorAll("*")];
  liveNodes.forEach((node, index) => {
    const target = clonedNodes[index];
    if (!target) return;
    const paint = getComputedStyle(node);
    for (const property of ["fill", "stroke", "color"] as const) {
      target.setAttribute(property, paint.getPropertyValue(property));
    }
  });
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = [
    `svg{${PITCH_VARS.map((v) => `${v}:${vars[v]};`).join("")}color:${foreground};}`,
    `text{font-family:${fontFamily};}`,
    `.fill-foreground{fill:${foreground};}`,
  ].join("\n");
  clone.insertBefore(styleEl, clone.firstChild);

  const xml = new XMLSerializer().serializeToString(clone);
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");

  const landscape = rect.width >= rect.height;
  paintSurface(ctx, width, height, vars);
  paintGrid(ctx, width, height, vars["--pitch-line-soft"], landscape);
  ctx.drawImage(img, 0, 0, width, height);
  paintVignette(ctx, width, height);

  return {
    dataUrl: canvas.toDataURL(
      format === "jpeg" ? "image/jpeg" : "image/png",
      opts.quality ?? 0.93,
    ),
    width,
    height,
  };
}

/** radial-gradient(120% 100% at 50% 0%, surface-2 0%, surface 62%, surface 100%) */
function paintSurface(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vars: Record<PitchVar, string>,
): void {
  const rx = 1.2 * w;
  const ry = 1.0 * h;
  const s = rx / ry;
  ctx.save();
  ctx.translate(w / 2, 0);
  ctx.scale(s, 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
  g.addColorStop(0, vars["--pitch-surface-2"]);
  g.addColorStop(0.62, vars["--pitch-surface"]);
  g.addColorStop(1, vars["--pitch-surface"]);
  ctx.fillStyle = g;
  ctx.fillRect(-w / (2 * s), 0, w / s, h);
  ctx.restore();
}

/** Faint technical grid with the same radial mask as the on-screen overlay. */
function paintGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string,
  landscape: boolean,
): void {
  const grid = document.createElement("canvas");
  grid.width = w;
  grid.height = h;
  const g = grid.getContext("2d");
  if (!g) return;

  g.strokeStyle = color;
  g.globalAlpha = 0.35;
  g.lineWidth = 1;
  const stepX = (landscape ? 1 / 12 : 1 / 8) * w;
  const stepY = (landscape ? 1 / 8 : 1 / 12) * h;
  for (let x = stepX; x < w - 0.5; x += stepX) {
    const px = Math.round(x) + 0.5;
    g.beginPath();
    g.moveTo(px, 0);
    g.lineTo(px, h);
    g.stroke();
  }
  for (let y = stepY; y < h - 0.5; y += stepY) {
    const py = Math.round(y) + 0.5;
    g.beginPath();
    g.moveTo(0, py);
    g.lineTo(w, py);
    g.stroke();
  }

  // maskImage: radial-gradient(120% 90% at 50% 50%, black 45%, transparent 100%)
  g.globalAlpha = 1;
  g.globalCompositeOperation = "destination-in";
  const rx = 0.6 * w;
  const ry = 0.45 * h;
  const s = rx / ry;
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(s, 1);
  const mask = g.createRadialGradient(0, 0, 0, 0, 0, ry);
  mask.addColorStop(0.45, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = mask;
  g.fillRect(-w / (2 * s), -h / 2, w / s, h);
  g.restore();

  ctx.drawImage(grid, 0, 0);
}

/** Approximates the stage's inset box-shadow: inset 0 0 90px 20px black/0.55. */
function paintVignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const depth = Math.max(40, Math.min(w, h) * 0.14);
  const edges: Array<[number, number, number, number]> = [
    [0, 0, 0, depth], // top
    [0, h, 0, h - depth], // bottom
    [0, 0, depth, 0], // left
    [w, 0, w - depth, 0], // right
  ];
  ctx.save();
  for (const [x0, y0, x1, y1] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "rgba(0,0,0,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
