/**
 * Pitch colour model. Instead of one "grass colour", the pitch is described by
 * every colour that is common on it (light and dark mowing stripes, shade,
 * worn patches). Players, the ball and the lines are rare colours and stay in
 * front. The model is a small 3D table (colour -> keep amount) that both the
 * live preview (GPU) and the native export (FFmpeg) read, so they agree.
 */
export const LUT_SIZE = 32;
const CELLS = LUT_SIZE * LUT_SIZE * LUT_SIZE;

export interface PitchSample {
  /** Colour histogram of the pitch area, LUT_SIZE^3 bins, red fastest. */
  readonly histogram: Float32Array;
  readonly pixels: number;
}

export interface PitchModel {
  /** LUT_SIZE^3 values, red fastest: 255 = certainly not pitch (player), 0 = pitch. */
  readonly alpha: Uint8Array;
  /**
   * Same layout, more generous: also 255 for colours that are only unusual on
   * this pitch (shade, dark skin, hair). They count as player only when they
   * touch something that certainly is one.
   */
  readonly weak: Uint8Array;
}

export interface FramePixels {
  readonly data: Uint8ClampedArray | Uint8Array;
  readonly width: number;
  readonly height: number;
}

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Colours a pitch can have: green, olive, sunlit yellow-green. Never skin, white, red, blue or black. */
export function pitchLike(r: number, g: number, b: number): boolean {
  return g >= r * 0.85 && g > b * 1.05 && luma(r, g, b) > 0.08;
}

const cell = (r: number, g: number, b: number) => r + LUT_SIZE * (g + LUT_SIZE * b);
const bin = (value: number) => Math.min(LUT_SIZE - 1, (value * LUT_SIZE) >> 8);

/**
 * Rows of the picture that are the pitch: the tallest unbroken block of rows
 * that are at least 70% pitch-coloured. Trees and stands above it are partly
 * green too, but never that evenly, so their dark greens stay out of the model.
 */
export function pitchBand(frame: FramePixels): readonly [number, number] | null {
  const { data, width, height } = frame;
  let best: [number, number] | null = null;
  let start = -1;
  for (let y = 0; y <= height; y += 1) {
    let like = 0;
    if (y < height) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (pitchLike(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255)) like += 1;
      }
    }
    const isPitch = y < height && like >= width * 0.7;
    if (isPitch && start < 0) start = y;
    if (!isPitch && start >= 0) {
      if (!best || y - start > best[1] - best[0]) best = [start, y];
      start = -1;
    }
  }
  return best;
}

/**
 * Reads the pitch from one or more frames, from the pitch rows only.
 * Null when too little of the picture is pitch.
 */
export function samplePitch(frames: readonly FramePixels[]): PitchSample | null {
  const histogram = new Float32Array(CELLS);
  let pixels = 0;
  let pitch = 0;
  for (const frame of frames) {
    const { data, width, height } = frame;
    if (width < 8 || height < 8) continue;
    const band = pitchBand(frame);
    if (!band || band[1] - band[0] < height * 0.15) continue;
    for (let i = band[0] * width * 4; i < band[1] * width * 4; i += 4) {
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      pixels += 1;
      if (pitchLike(r / 255, g / 255, b / 255)) pitch += 1;
      histogram[cell(bin(r), bin(g), bin(b))]! += 1;
    }
  }
  if (pixels < 2000 || pitch < pixels * 0.35) return null;
  return { histogram, pixels };
}

function blur3(source: Float32Array): Float32Array {
  let current = source;
  for (const stride of [1, LUT_SIZE, LUT_SIZE * LUT_SIZE]) {
    const next = new Float32Array(CELLS);
    for (let i = 0; i < CELLS; i += 1) {
      const position = Math.floor(i / stride) % LUT_SIZE;
      let sum = current[i]!;
      if (position > 0) sum += current[i - stride]!;
      if (position < LUT_SIZE - 1) sum += current[i + stride]!;
      next[i] = sum;
    }
    current = next;
  }
  return current;
}

export const DEFAULT_SENSITIVITY = 0.975;

/**
 * Builds the keep-table. `sensitivity` is the share of the pitch area treated
 * as pitch (0.9 keeps more in front, 0.995 removes more).
 */
export function buildPitchModel(sample: PitchSample, sensitivity = DEFAULT_SENSITIVITY): PitchModel {
  const counts = new Float32Array(CELLS);
  for (let b = 0; b < LUT_SIZE; b += 1) for (let g = 0; g < LUT_SIZE; g += 1) for (let r = 0; r < LUT_SIZE; r += 1) {
    const i = cell(r, g, b);
    if (pitchLike((r + 0.5) / LUT_SIZE, (g + 0.5) / LUT_SIZE, (b + 0.5) / LUT_SIZE)) counts[i] = sample.histogram[i]!;
  }
  const smooth = blur3(counts);
  const ranked = Array.from(smooth).filter((v) => v > 0).sort((a, b) => b - a);
  const total = ranked.reduce((sum, v) => sum + v, 0);
  const table = (share: number) => {
    let running = 0;
    let threshold = ranked[ranked.length - 1] ?? 1;
    for (const value of ranked) {
      running += value;
      if (running >= total * Math.min(0.999, Math.max(0.5, share))) { threshold = value; break; }
    }
    const keep = new Uint8Array(CELLS);
    for (let b = 0; b < LUT_SIZE; b += 1) for (let g = 0; g < LUT_SIZE; g += 1) for (let r = 0; r < LUT_SIZE; r += 1) {
      const i = cell(r, g, b);
      const like = pitchLike((r + 0.5) / LUT_SIZE, (g + 0.5) / LUT_SIZE, (b + 0.5) / LUT_SIZE);
      const pitch = like ? Math.min(1, Math.max(0, (smooth[i]! - threshold * 0.5) / (threshold * 0.5 + 1e-6))) : 0;
      keep[i] = Math.round((1 - pitch) * 255);
    }
    return keep;
  };
  return { alpha: table(sensitivity), weak: table(sensitivity - WEAK_MARGIN) };
}

/** How much less of the pitch the generous table removes than the certain one. */
export const WEAK_MARGIN = 0.075;
/**
 * The matte is worked out at half the picture size (four times less work per
 * frame, in the preview and in the export) and smoothed back up at the edge.
 */
export const MATTE_SCALE = 0.5;
/** Certain player pixels must have this share of the 5x5 around them certain too (specks have fewer). */
export const SEED_RADIUS = 2;
export function seedShare(cleanup: number): number {
  return cleanup >= 2 ? 12 / 25 : cleanup >= 1 ? 8 / 25 : 0;
}
/** Times a player grows by one matte pixel into touching "unusual" colours: heads, legs, boots. */
export const GROW_STEPS = 4;

export interface MatteOptions {
  /** 0 off, 1 normal, 2 strong speck removal. */
  readonly cleanup: number;
  /** Pixels shaved off every player edge (0..2). */
  readonly tighten: number;
}

/**
 * The matte rules, in plain code (the GPU preview and the FFmpeg export run
 * the same steps): drop specks, let certain player areas grow into touching
 * uncertain colours, then tighten the edge. Values 0..1, row by row.
 */
export function refineMatte(strong: Float32Array, weak: Float32Array, width: number, height: number, options: MatteOptions): Float32Array {
  const at = (plane: Float32Array, x: number, y: number) => plane[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))]!;
  const window = (plane: Float32Array, radius: number, pick: (a: number, b: number) => number, start: number) => {
    const out = new Float32Array(width * height);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      let value = start;
      for (let dy = -radius; dy <= radius; dy += 1) for (let dx = -radius; dx <= radius; dx += 1) value = pick(value, at(plane, x + dx, y + dy));
      out[y * width + x] = value;
    }
    return out;
  };
  let current = strong;
  const share = seedShare(options.cleanup);
  if (share > 0) {
    const area = (2 * SEED_RADIUS + 1) ** 2;
    const support = window(strong, SEED_RADIUS, (a, b) => a + b, 0);
    current = strong.map((value, i) => (support[i]! / area >= share ? value : 0));
  }
  for (let step = 0; step < GROW_STEPS; step += 1) {
    const grown = window(current, 1, Math.max, 0);
    current = current.map((value, i) => Math.max(value, Math.min(grown[i]!, weak[i]!)));
  }
  for (let step = 0; step < Math.min(2, Math.round(options.tighten)); step += 1) current = window(current, 1, Math.min, 1);
  return current;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / Math.max(0.00001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Generic green rule for a pitch that was not read yet: 1 = keep, 0 = grass. */
export function genericForegroundAlpha(red: number, green: number, blue: number): number {
  const maxOther = Math.max(red, blue);
  const keyed = smoothstep(0.045, 0.145, green - maxOther) * smoothstep(1.01, 1.12, green / Math.max(0.00001, maxOther));
  return 1 - keyed * smoothstep(0.05, 0.11, luma(red, green, blue));
}

let generic: PitchModel | null = null;
export function genericPitchModel(): PitchModel {
  if (generic) return generic;
  const alpha = new Uint8Array(CELLS);
  for (let b = 0; b < LUT_SIZE; b += 1) for (let g = 0; g < LUT_SIZE; g += 1) for (let r = 0; r < LUT_SIZE; r += 1) {
    alpha[cell(r, g, b)] = Math.round(genericForegroundAlpha((r + 0.5) / LUT_SIZE, (g + 0.5) / LUT_SIZE, (b + 0.5) / LUT_SIZE) * 255);
  }
  generic = { alpha, weak: alpha };
  return generic;
}

/** Keep amount (0..1) of one colour: the same three-way blend the GPU and FFmpeg use. */
export function modelAlpha(model: PitchModel, red: number, green: number, blue: number, table: Uint8Array = model.alpha): number {
  const at = (value: number) => {
    const x = Math.min(LUT_SIZE - 1, Math.max(0, value * LUT_SIZE - 0.5));
    const low = Math.min(LUT_SIZE - 2, Math.floor(x));
    return [low, x - low] as const;
  };
  const [r0, rf] = at(red), [g0, gf] = at(green), [b0, bf] = at(blue);
  let sum = 0;
  for (let db = 0; db < 2; db += 1) for (let dg = 0; dg < 2; dg += 1) for (let dr = 0; dr < 2; dr += 1) {
    const weight = (dr ? rf : 1 - rf) * (dg ? gf : 1 - gf) * (db ? bf : 1 - bf);
    sum += weight * table[cell(r0 + dr, g0 + dg, b0 + db)]!;
  }
  return sum / 255;
}

/** Edge ramp applied after the neighbourhood average: [low, high] in 0..1. */
export function edgeRamp(softness: number): readonly [number, number] {
  const width = Math.min(0.6, Math.max(0.06, softness));
  return [0.48 - width / 2, 0.48 + width / 2];
}

export const HALD_LEVEL = 8;
export const HALD_SIDE = HALD_LEVEL * HALD_LEVEL * HALD_LEVEL;

/** Both tables side by side for the GPU: red = certain, green = generous. */
export function modelTexels(model: PitchModel): Uint8Array {
  const out = new Uint8Array(CELLS * 2);
  for (let i = 0; i < CELLS; i += 1) { out[i * 2] = model.alpha[i]!; out[i * 2 + 1] = model.weak[i]!; }
  return out;
}

/** The model as a Hald colour table (raw RGB24, HALD_SIDE square) for FFmpeg's haldclut: red = certain, green = generous. */
export function haldClut(model: PitchModel): Uint8Array {
  const cube = HALD_LEVEL * HALD_LEVEL;
  const out = new Uint8Array(HALD_SIDE * HALD_SIDE * 3);
  let o = 0;
  for (let b = 0; b < cube; b += 1) for (let g = 0; g < cube; g += 1) for (let r = 0; r < cube; r += 1) {
    const at = [r / (cube - 1), g / (cube - 1), b / (cube - 1)] as const;
    out[o] = Math.round(modelAlpha(model, at[0], at[1], at[2]) * 255);
    out[o + 1] = Math.round(modelAlpha(model, at[0], at[1], at[2], model.weak) * 255);
    out[o + 2] = 0;
    o += 3;
  }
  return out;
}
