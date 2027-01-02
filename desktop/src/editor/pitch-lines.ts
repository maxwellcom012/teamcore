import type { PitchCalibration, PitchPin, Point } from "../core/contracts/telestration-engine";
import { outlineHandles, pitchMarkings, pitchView, toPitch } from "./pitch-calibration";

/**
 * Snapping a pitch reading onto the painted lines. The analyst places the outline roughly; this finds the
 * white paint actually in the picture and moves the whole outline so every visible marking (straight lines,
 * circle and arcs together) sits on it as closely as one flat pitch allows. It never invents a line: a result
 * is returned only when enough paint was found, and it reports how far the outline still is from the paint.
 */

export interface PaintMask { readonly data: Uint8Array; readonly width: number; readonly height: number }
export interface SnapResult {
  readonly calibration: PitchCalibration;
  /** Outline samples inside the picture, and how many of them found paint. */
  readonly seen: number;
  readonly matched: number;
  /** Median distance from the outline to the paint, in pixels of a 1920-wide picture. */
  readonly gap: number;
}

function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) { row += src[y * w + x]!; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row; }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      out[y * w + x] = (sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** White paint on grass: pale, clearly brighter than the grass around it, thin, and surrounded by green. */
export function paintedLines(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): PaintMask {
  const n = width * height, lum = new Float32Array(n), green = new Float32Array(n), pale = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    const r = rgba[i * 4]!, g = rgba[i * 4 + 1]!, b = rgba[i * 4 + 2]!;
    lum[i] = (r + g + b) / 3;
    green[i] = g > r && g > b ? 1 : 0;
    pale[i] = Math.max(r, g, b) - Math.min(r, g, b) < 75 ? 1 : 0;
  }
  const scale = width / 1280;
  const near = boxMean(lum, width, height, Math.max(3, Math.round(7 * scale)));
  const grass = boxMean(green, width, height, Math.max(6, Math.round(14 * scale)));
  // How much brighter than its surroundings grass normally is: the paint must stand well clear of that.
  let count = 0, total = 0, square = 0;
  for (let i = 0; i < n; i += 7) if (grass[i]! > 0.5) { const d = lum[i]! - near[i]!; count += 1; total += d; square += d * d; }
  const mean = count ? total / count : 0, spread = count ? Math.sqrt(Math.max(0, square / count - mean * mean)) : 0;
  const limit = Math.max(12, mean + 2.2 * spread);
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) if (pale[i] && grass[i]! > 0.45 && lum[i]! > 105 && lum[i]! - near[i]! > limit) data[i] = 1;
  return { data, width, height };
}

type M9 = readonly number[];
const project = (m: M9, p: Point) => { const w = m[6]! * p.x + m[7]! * p.y + m[8]!; return w > 1e-9 ? { x: (m[0]! * p.x + m[1]! * p.y + m[2]!) / w, y: (m[3]! * p.x + m[4]! * p.y + m[5]!) / w } : null; };

function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length, rows = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    if (Math.abs(rows[pivot]![col]!) < 1e-14) return null;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const f = rows[r]![col]! / rows[col]![col]!;
      for (let c = col; c <= n; c += 1) rows[r]![c]! -= f * rows[col]![c]!;
    }
  }
  const out = rows.map((row, i) => row[n]! / row[i]!);
  return out.every(Number.isFinite) ? out : null;
}

/** Outline samples in metres with the direction of the marking there, every half metre or so. */
function outlineSamples(pitchLength: number, pitchWidth: number, touchlines = true): { at: Point; next: Point }[] {
  const out: { at: Point; next: Point }[] = [];
  const side = pitchWidth / 2;
  for (const run of pitchMarkings(pitchLength, pitchWidth)) for (let i = 0; i + 1 < run.length; i += 1) {
    const a = run[i]!, b = run[i + 1]!;
    if (!touchlines && a.x === b.x && Math.abs(Math.abs(a.x) - side) < 1e-6) continue;
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 0.6));
    for (let s = 0; s < steps; s += 1) {
      const t = (s + 0.5) / steps;
      out.push({ at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, next: { x: a.x + (b.x - a.x) * (t + 0.02), y: a.y + (b.y - a.y) * (t + 0.02) } });
    }
  }
  return out;
}

interface Match { readonly X: Point; readonly q: Point; readonly n: Point; readonly gap: number; /** The marking runs across the pitch here (else along it). */ readonly across: boolean }

/** For each outline sample in the picture: the nearest painted stripe across the marking, within `reach` pixels. */
function matches(m: M9, samples: readonly { at: Point; next: Point }[], mask: PaintMask, reach: number): { seen: number; found: Match[] } {
  const { data, width, height } = mask, found: Match[] = [];
  let seen = 0;
  const on = (x: number, y: number) => { const xi = Math.round(x), yi = Math.round(y); return xi >= 0 && yi >= 0 && xi < width && yi < height && data[yi * width + xi] === 1; };
  for (const sample of samples) {
    const p = project(m, sample.at), p2 = project(m, sample.next);
    if (!p || !p2 || p.x < 4 || p.y < 4 || p.x > width - 5 || p.y > height - 5) continue;
    const tx = p2.x - p.x, ty = p2.y - p.y, tl = Math.hypot(tx, ty);
    if (!(tl > 1e-6)) continue;
    seen += 1;
    const n = { x: -ty / tl, y: tx / tl };
    let best: number | null = null;
    for (let s = -reach; s <= reach; s += 1) {
      if (!on(p.x + n.x * s, p.y + n.y * s)) continue;
      let end = s;
      while (end + 1 <= reach + 6 && on(p.x + n.x * (end + 1), p.y + n.y * (end + 1))) end += 1;
      const centre = (s + end) / 2;
      // A stripe, not a shirt or a patch: paint is only a few pixels across.
      if (end - s <= Math.max(8, width / 110) && (best == null || Math.abs(centre) < Math.abs(best))) best = centre;
      s = end;
    }
    if (best != null) found.push({ X: sample.at, q: { x: p.x + n.x * best, y: p.y + n.y * best }, n, gap: Math.abs(best), across: Math.abs(sample.next.x - sample.at.x) > Math.abs(sample.next.y - sample.at.y) });
  }
  return { seen, found };
}

/** One damped least-squares step of the outline towards the paint; distance is measured across each marking. */
function step(m: M9, found: readonly Match[], cut: number): M9 | null {
  const A = Array.from({ length: 8 }, () => new Array<number>(8).fill(0)), g = new Array<number>(8).fill(0);
  for (const f of found) {
    const w = m[6]! * f.X.x + m[7]! * f.X.y + m[8]!, u = m[0]! * f.X.x + m[1]! * f.X.y + m[2]!, v = m[3]! * f.X.x + m[4]! * f.X.y + m[5]!;
    const px = u / w, py = v / w, r = f.n.x * (px - f.q.x) + f.n.y * (py - f.q.y);
    // Far-off matches (a shirt, a second line) count for little.
    const weight = Math.abs(r) <= cut ? 1 : cut / Math.abs(r);
    const k = -(f.n.x * px + f.n.y * py) / w;
    const j = [f.n.x * f.X.x / w, f.n.x * f.X.y / w, f.n.x / w, f.n.y * f.X.x / w, f.n.y * f.X.y / w, f.n.y / w, k * f.X.x, k * f.X.y];
    for (let a = 0; a < 8; a += 1) { g[a]! -= weight * j[a]! * r; for (let b = 0; b < 8; b += 1) A[a]![b]! += weight * j[a]! * j[b]!; }
  }
  for (let a = 0; a < 8; a += 1) A[a]![a]! *= 1.001;
  const d = solve(A, g);
  return d ? [...m.slice(0, 8).map((value, i) => value + d[i]!), m[8]!] : null;
}

/**
 * The pitch width the paint shows: the touchline is looked for a few metres either side of where the reading
 * expects it. Pitches are not all the same width, and a wrong width would put the touchlines beside the paint.
 * Null when no touchline is clearly visible.
 */
function paintedWidth(m: M9, pitchLength: number, pitchWidth: number, mask: PaintMask): number | null {
  let best: { half: number; score: number } | null = null;
  const reach = Math.max(1, Math.round(mask.width / 900));
  for (let half = Math.max(22.5, pitchWidth / 2 - 5); half <= Math.min(45, pitchWidth / 2 + 5) + 1e-9; half += 0.1) {
    for (const sign of [-1, 1]) {
      const line: { at: Point; next: Point }[] = [];
      for (let y = 0.1; y < pitchLength; y += 0.2) line.push({ at: { x: sign * half, y }, next: { x: sign * half, y: y + 0.02 } });
      const { seen, found } = matches(m, line, mask, reach);
      if (found.length >= 24 && found.length >= seen * 0.4 && (!best || found.length > best.score)) best = { half, score: found.length };
    }
  }
  return best ? Math.round(best.half * 20) / 10 : null;
}

const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : Infinity; };

/** The refined outline as ordinary pins on recognisable spots, so it is saved, drawn and adjusted like any reading. */
function asPins(calibration: PitchCalibration, m: M9, width: number, height: number): PitchCalibration | null {
  const place = (pitch: Point): PitchPin | null => { const p = project(m, pitch); return p ? { pitch, image: { x: p.x / width, y: p.y / height } } : null; };
  const inside = (pin: PitchPin, margin: number) => pin.image.x > margin && pin.image.x < 1 - margin && pin.image.y > margin && pin.image.y < 1 - margin;
  const handles = outlineHandles(calibration.pitchLength, calibration.pitchWidth).map(place).filter((pin): pin is PitchPin => !!pin && inside(pin, 0.01));
  const picked: PitchPin[] = [];
  while (picked.length < 6 && handles.length) {
    // Furthest from those already chosen, so the pins span the picture.
    let best = 0, bestGap = -1;
    handles.forEach((pin, i) => {
      const gap = picked.length ? Math.min(...picked.map(other => Math.hypot(pin.image.x - other.image.x, pin.image.y - other.image.y))) : Math.hypot(pin.image.x - 0.5, pin.image.y - 0.5);
      if (gap > bestGap) { bestGap = gap; best = i; }
    });
    picked.push(handles.splice(best, 1)[0]!);
  }
  const base = { ...calibration, landmarks: [], corners: [] };
  for (let count = picked.length; count >= 4; count -= 1) {
    const candidate: PitchCalibration = { ...base, pins: picked.slice(0, count) };
    const view = pitchView(candidate);
    if (view && !view.approximate) return { ...candidate, base: [...view.toImage] };
  }
  // No four usable handles in the picture: pin four spots of grass instead.
  const current = pitchView(calibration);
  const spots = current && [{ x: 0.22, y: 0.42 }, { x: 0.78, y: 0.42 }, { x: 0.82, y: 0.86 }, { x: 0.18, y: 0.86 }].map(at => { const start = toPitch(current, at); return start ? place(start) : null; });
  if (!spots || spots.some(pin => !pin)) return null;
  const candidate: PitchCalibration = { ...base, pins: spots as PitchPin[] };
  const view = pitchView(candidate);
  return view && !view.approximate ? { ...candidate, base: [...view.toImage] } : null;
}

interface Fit { readonly m: M9; readonly width: number; readonly seen: number; readonly matched: number; readonly gap: number }

/** One descent from a starting view to the nearest arrangement of paint; null when it does not settle on enough paint. */
function descend(start: M9, calibration: PitchCalibration, mask: PaintMask): Fit | null {
  const unit = mask.width / 1280;
  let m = start, width = calibration.pitchWidth;
  // Box, circle and arc sizes are fixed by the laws, so they are fitted first; the touchlines join once the
  // paint has shown how wide this pitch really is.
  let samples = outlineSamples(calibration.pitchLength, width, false);
  const enough = matches(m, samples, mask, Math.round(30 * unit)).found.length >= 60;
  if (!enough) samples = outlineSamples(calibration.pitchLength, width);
  for (const [pass, reach] of [30, 22, 14, 9, 6, 4, 4].entries()) {
    if (enough && pass === 4) {
      const shown = paintedWidth(m, calibration.pitchLength, width, mask);
      width = shown ?? width;
      samples = outlineSamples(calibration.pitchLength, width, shown != null);
    }
    for (let round = 0; round < 3; round += 1) {
      const { found } = matches(m, samples, mask, Math.round(reach * unit));
      if (found.length < 24) return null;
      const next = step(m, found, Math.max(1.5, median(found.map(f => f.gap)) * 1.5));
      if (!next) return null;
      m = next;
    }
  }
  if (!enough) { const shown = paintedWidth(m, calibration.pitchLength, width, mask); if (shown != null) { width = shown; samples = outlineSamples(calibration.pitchLength, width); } }
  const final = matches(m, samples, mask, Math.round(4 * unit));
  const gap = median(final.found.map(f => f.gap)) * (1920 / mask.width);
  // Enough paint, close to it, and along markings in more than one direction (one line alone fixes nothing).
  const across = final.found.filter(f => f.across).length;
  if (final.found.length < 40 || final.found.length < final.seen * 0.2 || !(gap <= 2.5) || Math.min(across, final.found.length - across) < 8) return null;
  return { m, width, seen: final.seen, matched: final.found.length, gap };
}

/** The picture move that carries four picture points onto four others, as a 3x3. */
function quadMove(from: readonly Point[], to: readonly Point[]): M9 | null {
  const a: number[][] = [], b: number[] = [];
  from.forEach((p, i) => {
    const q = to[i]!;
    a.push([p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y]); b.push(q.x);
    a.push([0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y]); b.push(q.y);
  });
  const h = solve(a, b);
  return h ? [...h, 1] : null;
}

const times = (a: M9, b: M9): M9 => {
  const out: number[] = [];
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!);
  return out.map(value => value / out[8]!);
};

/**
 * Move a roughly placed outline onto the paint. A rough placement can sit between two arrangements of lines, so
 * the search also starts from small shifts of it and keeps the arrangement that puts the most outline on paint.
 * Null when the outline is not yet near enough, too little paint is visible, or the paint cannot be matched by
 * one flat pitch: the reading is then left exactly as it was.
 */
export function snapToPaint(calibration: PitchCalibration, mask: PaintMask): SnapResult | null {
  const view = pitchView(calibration);
  if (!view) return null;
  const { width: W, height: H } = mask, unit = W / 1280;
  const scaled: M9 = view.toImage.map((value, i) => (i < 3 ? value * W : i < 6 ? value * H : value));
  if (!(Math.abs(scaled[8]!) > 1e-12)) return null;
  const start: M9 = scaled.map(value => value / scaled[8]!);
  const anchors = [{ x: 0.25 * W, y: 0.3 * H }, { x: 0.75 * W, y: 0.3 * H }, { x: 0.75 * W, y: 0.8 * H }, { x: 0.25 * W, y: 0.8 * H }];
  // The outline may only have been nudged into place, never thrown somewhere else.
  const near = (m: M9) => [{ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }, { x: 0.5, y: 0.8 }].every(spot => {
    const metres = toPitch(view, spot), now = metres && project(m, metres);
    return !!now && Math.hypot(now.x / W - spot.x, (now.y / H - spot.y) * (H / W)) <= 0.16;
  });
  let seed = 20261;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  let best: Fit | null = null;
  const score = (fit: Fit) => fit.matched - 0.6 * (fit.seen - fit.matched);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const spread = attempt === 0 ? 0 : [14, 32, 60][attempt % 3]! * unit;
    const move = spread ? quadMove(anchors, anchors.map(p => ({ x: p.x + random() * spread, y: p.y + random() * spread }))) : null;
    const fit = descend(move ? times(move, start) : start, calibration, mask);
    // Outline that lies on grass with no paint under it counts against an arrangement: a box laid over the wrong lines leaves much of itself bare.
    if (fit && near(fit.m) && (!best || score(fit) > score(best) + 3 || (Math.abs(score(fit) - score(best)) <= 3 && fit.gap < best.gap))) best = fit;
    if ((globalThis as any).SNAPLOG && fit) console.log(attempt, fit.seen, fit.matched, fit.gap, near(fit.m));
  }
  if (!best) return null;
  const pinned = asPins({ ...calibration, pitchWidth: best.width }, best.m, W, H);
  return pinned ? { calibration: pinned, seen: best.seen, matched: best.matched, gap: best.gap } : null;
}

/** How closely a reading's outline sits on the paint, without changing it. */
export function paintAgreement(calibration: PitchCalibration, mask: PaintMask): { seen: number; matched: number; gap: number } | null {
  const view = pitchView(calibration);
  if (!view) return null;
  const { width, height } = mask;
  const m = view.toImage.map((value, i) => (i < 3 ? value * width : i < 6 ? value * height : value));
  const result = matches(m, outlineSamples(calibration.pitchLength, calibration.pitchWidth), mask, Math.round(30 * width / 1280));
  return { seen: result.seen, matched: result.found.length, gap: median(result.found.map(f => f.gap)) * (1920 / width) };
}


/** The paint in a video picture, read at a working size; null when the picture cannot be read. */
export function paintIn(source: CanvasImageSource): PaintMask | null {
  const sized = source as { videoWidth?: number; videoHeight?: number; width?: unknown; height?: unknown };
  const w = sized.videoWidth ?? (typeof sized.width === "number" ? sized.width : 0), h = sized.videoHeight ?? (typeof sized.height === "number" ? sized.height : 0);
  if (!(w > 0 && h > 0)) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = Math.round((1280 * h) / w);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return paintedLines(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch { return null; }
}
