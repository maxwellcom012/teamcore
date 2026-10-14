// Generic SVG → raster helper for chart exports (radars, non-pitch charts).
//
// The pitch rasterizer repaints the stage backdrop and only resolves the
// --pitch-* tokens, which is wrong for a chart. This variant resolves the
// category tokens the radar uses, paints a flat light background so the PDF
// stays readable on paper, and otherwise serializes the live SVG as-is.

export interface RasterizedSvg {
  dataUrl: string;
  width: number;
  height: number;
}

const CHART_VARS = [
  "--cat-attacking",
  "--cat-creation",
  "--cat-defensive",
  "--cat-goalkeeping",
  "--cat-participation",
  "--cat-other",
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
  "--border",
  "--muted-foreground",
  "--foreground",
  "--pitch-ink",
  "--primary",
] as const;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not rasterize the chart"));
    img.src = src;
  });
}

export async function rasterizeSvg(
  svg: SVGSVGElement,
  opts: { scale?: number; background?: string; minWidth?: number } = {},
): Promise<RasterizedSvg> {
  const rect = svg.getBoundingClientRect();
  const ratio =
    rect.width > 2 && rect.height > 2
      ? rect.height / rect.width
      : (svg.viewBox?.baseVal?.height || 1) / (svg.viewBox?.baseVal?.width || 1);

  const scale = opts.scale ?? 2;
  const width = Math.max(opts.minWidth ?? 700, Math.round((rect.width || 480) * scale));
  const height = Math.max(2, Math.round(width * ratio));

  const css = getComputedStyle(svg);
  const decls: string[] = [];
  for (const v of CHART_VARS) {
    const value = css.getPropertyValue(v).trim();
    if (value) decls.push(`${v}:${value};`);
  }
  const fontFamily = getComputedStyle(document.body).fontFamily;
  const fgProbe = svg.querySelector(".fill-foreground") as SVGElement | null;
  const foreground =
    (fgProbe ? getComputedStyle(fgProbe).fill : "") ||
    css.getPropertyValue("color").trim() ||
    "#0f172a";

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = [
    `svg{${decls.join("")}color:${foreground};}`,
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
  ctx.fillStyle = opts.background ?? "#0f172a";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return { dataUrl: canvas.toDataURL("image/jpeg", 0.94), width, height };
}
