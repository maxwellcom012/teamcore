// PNG export for the pitch stage. Uses the shared rasterizer so the
// downloaded image matches the on-screen stage exactly (theme tokens,
// backdrop, grid, vignette) in every club theme.

import { rasterizeStage } from "../map-engine/rasterize-stage";

export async function downloadStagePng(svg: SVGSVGElement, filename: string): Promise<void> {
  const shot = await rasterizeStage(svg, { scale: 2, format: "png" });
  const a = document.createElement("a");
  a.href = shot.dataUrl;
  a.download = `${filename}.png`;
  a.click();
}
