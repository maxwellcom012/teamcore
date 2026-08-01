// PNG export for the pitch stage. Serializes the live SVG, rasterizes it on
// a canvas at 2x and triggers a download. Presentation utility only — it does
// not touch the report/export engines.

const PITCH_BG_TOP = "#1b4433";
const PITCH_BG_MID = "#215a41";

export async function downloadStagePng(svg: SVGSVGElement, filename: string): Promise<void> {
  const rect = svg.getBoundingClientRect();
  const width = Math.max(900, Math.round(rect.width * 2));
  const height = Math.round((width * 2) / 3);

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  const xml = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;

  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Could not rasterize the pitch"));
    img.src = url;
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, PITCH_BG_TOP);
  grad.addColorStop(0.5, PITCH_BG_MID);
  grad.addColorStop(1, PITCH_BG_TOP);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const href = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = href;
  a.download = `${filename}.png`;
  a.click();
}
