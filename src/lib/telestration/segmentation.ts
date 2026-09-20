// Foreground (player) segmentation for telestration.
//
// Broadcast telestration puts ground drawings on the pitch and keeps every
// person in front of them. The old implementation keyed on "is this pixel
// green", which fails on worn turf, shadows, blue running tracks and green
// goalkeeper kits. This pipeline instead learns the background of the frame
// itself and calls everything that does not belong to it foreground:
//
//   1. the frame is split into horizontal bands (stands, track, pitch),
//   2. each band's dominant colour becomes that band's background reference,
//   3. a pixel far from its band reference in chroma/brightness is foreground,
//   4. the raw score is cleaned up morphologically and feathered to a soft
//      alpha so players have no halo and kits have no holes.
//
// Nothing here touches the DOM, so it runs inside a Web Worker. The functions
// are pure: same pixels in, same mask out.

export type SegmentationQuality = "performance" | "balanced" | "high";

export interface SegmentationResult {
  /** Soft alpha (0–255) per pixel: 255 = person, 0 = background. */
  alpha: Uint8ClampedArray;
  width: number;
  height: number;
  /** 0–1. Low values mean the mask should not be trusted for occlusion. */
  confidence: number;
  /** Share of the frame classified as person. */
  foregroundRatio: number;
}

export interface SegmentationOptions {
  quality?: SegmentationQuality;
  /** Raises/lowers how different from the background a person must be. */
  sensitivity?: number;
}

/** Sampling width used for each quality step. */
export const QUALITY_WIDTH: Record<SegmentationQuality, number> = {
  performance: 192,
  balanced: 320,
  high: 512,
};

export const QUALITY_LABEL: Record<SegmentationQuality, string> = {
  performance: "Performance",
  balanced: "Balanced",
  high: "High",
};

/** Number of horizontal bands the background model is built from. */
const BANDS = 14;
const CHROMA_BINS = 16;
const LUMA_BINS = 8;

interface BandModel {
  cr: number;
  cg: number;
  luma: number;
  /** Spread of the dominant cluster, used as a per-band tolerance. */
  spread: number;
}

function bandOf(y: number, height: number): number {
  const band = Math.floor((y / Math.max(1, height)) * BANDS);
  return band < 0 ? 0 : band >= BANDS ? BANDS - 1 : band;
}

/**
 * Learns one background colour per horizontal band by taking the most common
 * (chroma, brightness) cell in that band. The pitch, the track and the stands
 * each get their own reference, so the model never assumes green grass.
 */
export function buildBackgroundModel(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): BandModel[] {
  const binCount = CHROMA_BINS * CHROMA_BINS * LUMA_BINS;
  const hist = new Int32Array(BANDS * binCount);

  const crOf = (r: number, g: number, b: number) => r / Math.max(1, r + g + b);
  const cgOf = (r: number, g: number, b: number) => g / Math.max(1, r + g + b);

  for (let y = 0; y < height; y++) {
    const band = bandOf(y, height);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = pixels[i]!;
      const g = pixels[i + 1]!;
      const b = pixels[i + 2]!;
      const cr = Math.min(CHROMA_BINS - 1, Math.floor(crOf(r, g, b) * CHROMA_BINS));
      const cg = Math.min(CHROMA_BINS - 1, Math.floor(cgOf(r, g, b) * CHROMA_BINS));
      const luma = (r * 299 + g * 587 + b * 114) / 1000;
      const lb = Math.min(LUMA_BINS - 1, Math.floor((luma / 256) * LUMA_BINS));
      hist[band * binCount + (cr * CHROMA_BINS + cg) * LUMA_BINS + lb]! += 1;
    }
  }

  const bestBin = new Int32Array(BANDS).fill(-1);
  const dominance = new Float64Array(BANDS);
  for (let band = 0; band < BANDS; band++) {
    let best = -1;
    let bestCount = 0;
    let total = 0;
    for (let bin = 0; bin < binCount; bin++) {
      const count = hist[band * binCount + bin]!;
      total += count;
      if (count > bestCount) {
        bestCount = count;
        best = bin;
      }
    }
    bestBin[band] = total === 0 ? -1 : best;
    dominance[band] = total === 0 ? 0 : bestCount / total;
  }

  // Second pass: average the pixels that fall in each band's dominant cell.
  // Using the true average instead of the bin centre removes the rounding error
  // that would otherwise make plain turf look different from its own model.
  const sumCr = new Float64Array(BANDS);
  const sumCg = new Float64Array(BANDS);
  const sumLuma = new Float64Array(BANDS);
  const count = new Float64Array(BANDS);
  for (let y = 0; y < height; y++) {
    const band = bandOf(y, height);
    if (bestBin[band] === -1) continue;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = pixels[i]!;
      const g = pixels[i + 1]!;
      const b = pixels[i + 2]!;
      const cr = Math.min(CHROMA_BINS - 1, Math.floor(crOf(r, g, b) * CHROMA_BINS));
      const cg = Math.min(CHROMA_BINS - 1, Math.floor(cgOf(r, g, b) * CHROMA_BINS));
      const luma = (r * 299 + g * 587 + b * 114) / 1000;
      const lb = Math.min(LUMA_BINS - 1, Math.floor((luma / 256) * LUMA_BINS));
      if ((cr * CHROMA_BINS + cg) * LUMA_BINS + lb !== bestBin[band]) continue;
      sumCr[band]! += r / Math.max(1, r + g + b);
      sumCg[band]! += g / Math.max(1, r + g + b);
      sumLuma[band]! += luma;
      count[band]! += 1;
    }
  }

  const models: BandModel[] = [];
  for (let band = 0; band < BANDS; band++) {
    const n = count[band]!;
    if (n === 0) {
      models.push({ cr: 0.33, cg: 0.33, luma: 128, spread: 1.9 });
      continue;
    }
    // A band where the dominant colour covers little of the band (a crowded
    // final third, a busy stand) gets a wider tolerance so we do not mark half
    // the band as person.
    const dom = dominance[band]!;
    models.push({
      cr: sumCr[band]! / n,
      cg: sumCg[band]! / n,
      luma: sumLuma[band]! / n,
      spread: dom > 0.25 ? 1 : dom > 0.12 ? 1.35 : 1.9,
    });
  }
  return models;
}

/**
 * Builds a "what does the surface around this pixel look like" estimate using
 * integral images, then scores each pixel against its own neighbourhood.
 *
 * This is what makes mown stripes, worn patches, shadows, the running track and
 * the stands all read as background: each of them is its own local surface. A
 * player is small compared with the window, so they barely move their own
 * reference and stand out strongly from it.
 */
function localScore(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  models: BandModel[],
  sensitivity: number,
  radius: number,
): Uint8ClampedArray {
  const n = width * height;
  const cr = new Float32Array(n);
  const cg = new Float32Array(n);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = pixels[i * 4]!;
    const g = pixels[i * 4 + 1]!;
    const b = pixels[i * 4 + 2]!;
    const sum = Math.max(1, r + g + b);
    cr[i] = (r / sum) * 255;
    cg[i] = (g / sum) * 255;
    lum[i] = (r * 299 + g * 587 + b * 114) / 1000;
  }

  const integral = (src: Float32Array, square: boolean) => {
    const w = width + 1;
    const out = new Float64Array(w * (height + 1));
    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      for (let x = 0; x < width; x++) {
        const v = src[y * width + x]!;
        rowSum += square ? v * v : v;
        out[(y + 1) * w + (x + 1)] = out[y * w + (x + 1)]! + rowSum;
      }
    }
    return out;
  };

  const sums = [integral(cr, false), integral(cg, false), integral(lum, false)];
  const squares = [integral(cr, true), integral(cg, true), integral(lum, true)];
  const w1 = width + 1;
  const boxSum = (table: Float64Array, x0: number, y0: number, x1: number, y1: number) =>
    table[y1 * w1 + x1]! - table[y0 * w1 + x1]! - table[y1 * w1 + x0]! + table[y0 * w1 + x0]!;

  const out = new Uint8ClampedArray(n);
  for (let y = 0; y < height; y++) {
    const spread = models[bandOf(y, height)]!.spread;
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const i = y * width + x;

      let d = 0;
      let tol = 0;
      for (let c = 0; c < 3; c++) {
        const mean = boxSum(sums[c]!, x0, y0, x1, y1) / area;
        const meanSq = boxSum(squares[c]!, x0, y0, x1, y1) / area;
        const sd = Math.sqrt(Math.max(0, meanSq - mean * mean));
        const value = c === 0 ? cr[i]! : c === 1 ? cg[i]! : lum[i]!;
        // Colour carries the decision; brightness counts a quarter, so shade
        // and sunlight on the same turf do not become players.
        const weight = c === 2 ? 0.25 : 1;
        d += Math.abs(value - mean) * weight;
        tol += (1.4 + sd * 0.85) * weight;
      }
      const near = (tol / sensitivity) * Math.min(1, spread);
      const far = near * 1.9;
      const t = (d - near) / Math.max(1, far - near);
      out[i] = t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * 255);
    }
  }
  return out;
}


function threshold(src: Uint8ClampedArray, level: number): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = src[i]! >= level ? 1 : 0;
  return out;
}

function dilate(src: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let on = 0;
      for (let dy = -radius; dy <= radius && !on; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          if (src[yy * width + xx]) {
            on = 1;
            break;
          }
        }
      }
      out[y * width + x] = on;
    }
  }
  return out;
}

function erode(src: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let all = 1;
      for (let dy = -radius; dy <= radius && all; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          if (!src[yy * width + xx]) {
            all = 0;
            break;
          }
        }
      }
      out[y * width + x] = all;
    }
  }
  return out;
}

/**
 * Drops specks smaller than `minArea` (noise on the grass) and fills holes
 * smaller than `maxHole` (a green goalkeeper shirt inside a player blob).
 */
export function cleanBlobs(
  src: Uint8Array,
  width: number,
  height: number,
  minArea: number,
  maxHole: number,
): Uint8Array {
  const out = src.slice();
  const visited = new Uint8Array(src.length);
  const stack: number[] = [];

  const sweep = (target: 0 | 1, limit: number, replaceWith: 0 | 1) => {
    visited.fill(0);
    for (let start = 0; start < out.length; start++) {
      if (visited[start] || out[start] !== target) continue;
      stack.length = 0;
      stack.push(start);
      visited[start] = 1;
      const blob: number[] = [];
      let touchesEdge = false;
      while (stack.length > 0) {
        const idx = stack.pop()!;
        blob.push(idx);
        const x = idx % width;
        const y = (idx - x) / width;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesEdge = true;
        const push = (n: number) => {
          if (visited[n] || out[n] !== target) return;
          visited[n] = 1;
          stack.push(n);
        };
        if (x > 0) push(idx - 1);
        if (x < width - 1) push(idx + 1);
        if (y > 0) push(idx - width);
        if (y < height - 1) push(idx + width);
      }
      // Background regions that reach the frame edge are the real background;
      // only enclosed pockets count as holes worth filling.
      const fillable = target === 1 ? true : !touchesEdge;
      if (fillable && blob.length <= limit) {
        for (const idx of blob) out[idx] = replaceWith;
      }
    }
  };

  sweep(1, minArea, 0);
  sweep(0, maxHole, 1);
  return out;
}


/** Separable box blur used to feather the mask edge. */
export function feather(
  src: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const tmp = new Float32Array(src.length);
  const out = new Uint8ClampedArray(src.length);
  const span = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = Math.min(width - 1, Math.max(0, x + dx));
        sum += src[y * width + xx]!;
      }
      tmp[y * width + x] = sum / span;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = Math.min(height - 1, Math.max(0, y + dy));
        sum += tmp[yy * width + x]!;
      }
      // Bias the curve upward so the body stays fully opaque and only the
      // outline fades — that is what stops halos appearing around players.
      const v = Math.min(1, (sum / span) * 1.45);
      out[y * width + x] = Math.round(v * 255);
    }
  }
  return out;
}

/**
 * Mask of the dominant playing surface: the single most common chroma cluster
 * in the frame. On a football frame that is the turf, whatever its wear or
 * shade, so it works where a fixed "is green" test does not.
 */
export function buildSurfaceMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 18,
): Uint8Array {
  const n = width * height;
  const bins = 24;
  const hist = new Int32Array(bins * bins);
  const cr = new Float32Array(n);
  const cg = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = pixels[i * 4]!;
    const g = pixels[i * 4 + 1]!;
    const b = pixels[i * 4 + 2]!;
    const sum = Math.max(1, r + g + b);
    cr[i] = (r / sum) * 255;
    cg[i] = (g / sum) * 255;
    const a = Math.min(bins - 1, Math.floor((cr[i]! / 256) * bins));
    const c = Math.min(bins - 1, Math.floor((cg[i]! / 256) * bins));
    hist[a * bins + c]!++;
  }
  let best = -1;
  let bestBin = 0;
  for (let i = 0; i < hist.length; i++) {
    if (hist[i]! > best) {
      best = hist[i]!;
      bestBin = i;
    }
  }
  let sumCr = 0;
  let sumCg = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.min(bins - 1, Math.floor((cr[i]! / 256) * bins));
    const c = Math.min(bins - 1, Math.floor((cg[i]! / 256) * bins));
    if (a * bins + c === bestBin) {
      sumCr += cr[i]!;
      sumCg += cg[i]!;
      count++;
    }
  }
  const mask = new Uint8Array(n);
  if (count === 0) return mask;
  const refCr = sumCr / count;
  const refCg = sumCg / count;
  for (let i = 0; i < n; i++) {
    mask[i] = Math.hypot(cr[i]! - refCr, cg[i]! - refCg) < tolerance ? 1 : 0;
  }
  return mask;
}

/**
 * Keeps only person-shaped regions standing on the playing surface. Pitch
 * lines are wide and flat, stands and hoardings are huge and off-surface, so
 * both are dropped while upright player silhouettes survive.
 */
export function keepPersonBlobs(
  src: Uint8Array,
  width: number,
  height: number,
  surface: Uint8Array,
  minArea: number,
  maxArea: number,
): Uint8Array {
  const out = new Uint8Array(src.length);
  const visited = new Uint8Array(src.length);
  const stack: number[] = [];
  const maxHeight = Math.max(4, Math.round(height * 0.35));
  for (let start = 0; start < src.length; start++) {
    if (visited[start] || !src[start]) continue;
    stack.length = 0;
    stack.push(start);
    visited[start] = 1;
    const blob: number[] = [];
    let x0 = width;
    let x1 = 0;
    let y0 = height;
    let y1 = 0;
    let onSurface = 0;
    while (stack.length > 0) {
      const idx = stack.pop()!;
      blob.push(idx);
      const x = idx % width;
      const y = (idx - x) / width;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const below = Math.min(height - 1, y + 3) * width + x;
      const above = Math.max(0, y - 3) * width + x;
      if (surface[below] || surface[above]) onSurface++;
      const push = (n: number) => {
        if (visited[n] || !src[n]) return;
        visited[n] = 1;
        stack.push(n);
      };
      if (x > 0) push(idx - 1);
      if (x < width - 1) push(idx + 1);
      if (y > 0) push(idx - width);
      if (y < height - 1) push(idx + width);
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const personLike =
      blob.length >= minArea &&
      blob.length <= maxArea &&
      bh <= maxHeight &&
      bh >= bw * 0.7 &&
      blob.length / (bw * bh) >= 0.3 &&
      onSurface / blob.length > 0.25;
    if (personLike) for (const idx of blob) out[idx] = 1;
  }
  return out;
}

/** Removes connected regions larger than `maxArea` — surfaces, not people. */
export function dropOversizedBlobs(
  src: Uint8Array,
  width: number,
  height: number,
  maxArea: number,
): Uint8Array {
  const out = src.slice();
  const visited = new Uint8Array(src.length);
  const stack: number[] = [];
  for (let start = 0; start < out.length; start++) {
    if (visited[start] || !out[start]) continue;
    stack.length = 0;
    stack.push(start);
    visited[start] = 1;
    const blob: number[] = [];
    while (stack.length > 0) {
      const idx = stack.pop()!;
      blob.push(idx);
      const x = idx % width;
      const y = (idx - x) / width;
      const push = (n: number) => {
        if (visited[n] || !out[n]) return;
        visited[n] = 1;
        stack.push(n);
      };
      if (x > 0) push(idx - 1);
      if (x < width - 1) push(idx + 1);
      if (y > 0) push(idx - width);
      if (y < height - 1) push(idx + width);
    }
    if (blob.length > maxArea) for (const idx of blob) out[idx] = 0;
  }
  return out;
}

/**
 * Full pipeline: background model, person score, morphological cleanup,
 * feathering and a confidence estimate.
 */

export function segmentForeground(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: SegmentationOptions = {},
): SegmentationResult {
  const quality = options.quality ?? "balanced";
  const sensitivity = options.sensitivity ?? 1;
  const models = buildBackgroundModel(pixels, width, height);
  // The window is roughly two player-widths, so a person never becomes their
  // own background while a stripe or a worn patch does.
  const radius = Math.max(8, Math.round(width / 26));
  const score = localScore(pixels, width, height, models, sensitivity, radius);

  let binary = threshold(score, 120);
  // Close first (fill kit detail and thin gaps), then open (drop specks).
  binary = erode(dilate(binary, width, height, 1), width, height, 1);
  const scale = width / 320;
  const minArea = Math.max(3, Math.round(2.5 * scale * scale));
  const maxHole = Math.max(6, Math.round(90 * scale * scale));
  binary = cleanBlobs(binary, width, height, minArea, maxHole);
  // Anything far bigger than a player is a surface, not a person: a stand, a
  // hoarding or the sky. Dropping those keeps the mask about people.
  // Keep only upright, player-sized regions standing on the playing surface:
  // that drops pitch lines, stands, hoardings, sky and dugout furniture.
  const surface = buildSurfaceMask(pixels, width, height);
  binary = keepPersonBlobs(
    binary,
    width,
    height,
    surface,
    minArea,
    Math.max(300, Math.round(0.02 * width * height)),
  );
  // A single dilation grows the silhouette just past the player outline so the
  // drawing never bleeds onto a boot or shoulder.
  binary = dilate(binary, width, height, quality === "performance" ? 1 : 2);

  let fg = 0;
  for (let i = 0; i < binary.length; i++) fg += binary[i]!;
  const foregroundRatio = fg / binary.length;

  const alpha = feather(binary, width, height, quality === "high" ? 2 : 1);

  // A football frame has a few percent of people in it. Far outside that range
  // the model has latched onto something else (a cut, a replay graphic, a
  // close-up) and callers should fall back instead of showing wrong occlusion.
  const confidence =
    foregroundRatio < 0.0015
      ? 0
      : foregroundRatio > 0.35
        ? 0
        : foregroundRatio > 0.22
          ? 0.4
          : foregroundRatio < 0.16
            ? 1
            : 0.7;


  return { alpha, width, height, confidence, foregroundRatio };
}
