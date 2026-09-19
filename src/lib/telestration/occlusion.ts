// Grass isolation ("chroma key") for telestration.
//
// Broadcast telestration keeps ground drawings on the grass and lets players
// stand in front of them. We do the same with a fast green-dominance key: the
// frame is sampled at low resolution, every grass pixel becomes opaque in a
// mask, and ground drawings are clipped to that mask. Players, the ball, lines
// on kit and the crowd stay clear of the drawing.
//
// No machine learning, no tracking: one pass over a small pixel buffer, so it
// runs comfortably on a paused frame on a laptop.

export interface GrassMaskOptions {
  /** Sampling width in pixels; height follows the frame aspect. */
  sampleWidth?: number;
  /** How much greener than red/blue a pixel must be to count as grass. */
  strength?: number;
}

/**
 * Builds a mask canvas where grass is opaque and everything else transparent.
 * Returns null when the frame cannot be read (for example a cross-origin video
 * the browser refuses to copy), so callers fall back to flat drawing.
 */
export function buildGrassMask(
  video: HTMLVideoElement,
  options: GrassMaskOptions = {},
): HTMLCanvasElement | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const sampleWidth = Math.max(64, Math.min(options.sampleWidth ?? 320, vw));
  const width = Math.round(sampleWidth);
  const height = Math.max(1, Math.round((vh / vw) * width));

  const frame = document.createElement("canvas");
  frame.width = width;
  frame.height = height;
  const fctx = frame.getContext("2d", { willReadFrequently: true });
  if (!fctx) return null;

  let data: ImageData;
  try {
    fctx.drawImage(video, 0, 0, width, height);
    data = fctx.getImageData(0, 0, width, height);
  } catch {
    return null;
  }

  const strength = options.strength ?? 1.06;
  const pixels = data.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const isGrass = g > r * strength && g > b * strength && g > 28;
    pixels[i] = 255;
    pixels[i + 1] = 255;
    pixels[i + 2] = 255;
    pixels[i + 3] = isGrass ? 255 : 0;
  }
  fctx.putImageData(data, 0, 0);

  // A light blur softens the key so drawing edges do not look stair-stepped.
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const mctx = mask.getContext("2d");
  if (!mctx) return null;
  mctx.filter = "blur(1px)";
  mctx.drawImage(frame, 0, 0);
  return mask;
}

/** Keeps only the parts of a drawing canvas that fall on grass. */
export function clipToGrass(
  ctx: CanvasRenderingContext2D,
  mask: HTMLCanvasElement,
  width: number,
  height: number,
) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0, width, height);
  ctx.restore();
}
