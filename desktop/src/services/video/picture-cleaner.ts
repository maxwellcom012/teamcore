import type { VideoEngine } from "../../core/contracts";

/**
 * Broadcast recordings are often interlaced: every stored picture holds two half-pictures taken at
 * different moments. The WebView shows them woven together, so anything moving appears twice on a
 * paused or stepped frame. This service detects that from the decoded pixels and shows a cleaned
 * picture over the video; the original file is never changed.
 */
export type CleaningMode = "auto" | "on" | "off";
export interface CleaningState {
  readonly mode: CleaningMode;
  /** Measured on this video's own frames; never taken from file metadata. */
  readonly detected: boolean;
  readonly active: boolean;
  /** False when the WebView has no WebGL2: the control is then shown as unavailable. */
  readonly available: boolean;
}

/** Progressive football footage measured ≤ 0.00024; woven footage ≥ 0.0009 even with a still camera. */
export const COMB_LIMIT = 0.0006;

/**
 * Share of sampled pixels that form a weave: a row differs strongly from both neighbours while the
 * rows of its own half-picture (two above, two below) and the two neighbours agree with each other.
 * A one-pixel line in an ordinary picture fails the "own half-picture agrees" part.
 */
export function combShare(pixels: ArrayLike<number>, width: number, height: number): number {
  if (width < 2 || height < 5) return 0;
  let hits = 0;
  let total = 0;
  const row = width * 4;
  for (let y = 2; y < height - 2; y += 1) {
    const at = y * row + 1; // green carries most of the brightness
    for (let x = 0; x < width; x += 2) {
      const i = at + x * 4;
      const c = pixels[i]!;
      const a = pixels[i - row]!;
      const b = pixels[i + row]!;
      total += 1;
      if ((c - a) * (c - b) <= 400) continue;
      if (Math.abs(a - b) >= 10 || Math.abs(c - pixels[i - 2 * row]!) >= 10 || Math.abs(c - pixels[i + 2 * row]!) >= 10) continue;
      hits += 1;
    }
  }
  return total ? hits / total : 0;
}

const VERTEX = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
/** Keeps one half-picture whole; rows of the other are rebuilt only where they weave, so still detail stays sharp. */
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uFrame;
out vec4 color;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 size = textureSize(uFrame, 0);
  vec3 c = texelFetch(uFrame, p, 0).rgb;
  if ((p.y & 1) == 0 || p.y < 1 || p.y >= size.y - 1) { color = vec4(c, 1.0); return; }
  vec3 a = texelFetch(uFrame, p - ivec2(0, 1), 0).rgb;
  vec3 b = texelFetch(uFrame, p + ivec2(0, 1), 0).rgb;
  float weave = (luma(c) - luma(a)) * (luma(c) - luma(b));
  color = vec4(mix(c, (a + b) * 0.5, smoothstep(0.0006, 0.003, weave)), 1.0);
}`;

export interface PictureCleaner {
  get(): CleaningState;
  subscribe(listener: () => void): () => void;
  setMode(mode: CleaningMode): void;
  /** The canvas shown over the video; null releases it. */
  attach(canvas: HTMLCanvasElement | null): void;
  /** The cleaned current frame for compositing, or null when the plain video should be used. */
  source(): HTMLCanvasElement | null;
  dispose(): void;
}

const MODE_KEY = "teamcore.pictureCleaning";
const SAMPLE_W = 960;
const SAMPLE_H = 540;

export function createPictureCleaner(engine: VideoEngine, storage: Pick<Storage, "getItem" | "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage): PictureCleaner {
  const saved = storage?.getItem(MODE_KEY);
  let mode: CleaningMode = saved === "on" || saved === "off" ? saved : "auto";
  let detected = false;
  let available = true;
  let state: CleaningState = { mode, detected, active: false, available };
  const listeners = new Set<() => void>();
  const publish = () => {
    const active = available && (mode === "on" || (mode === "auto" && detected));
    if (state.mode === mode && state.detected === detected && state.active === active && state.available === available) return;
    state = { mode, detected, active, available };
    if (canvas) canvas.style.display = active ? "" : "none";
    for (const listener of listeners) listener();
  };

  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let texture: WebGLTexture | null = null;
  let probe: HTMLCanvasElement | null = null;
  let media: unknown = null;
  let lastFrame = -1;
  let wasPlaying = false;
  let lastPicture = -1;
  let playTicks = 0;
  let pending: number | null = null;

  const video = () => engine.frameSource() as (HTMLVideoElement | null);

  const prepare = (): boolean => {
    if (gl) return true;
    if (!canvas || !available) return false;
    try {
      const context = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
      if (!context) throw new Error("WebGL2 is unavailable");
      const program = context.createProgram()!;
      for (const [type, text] of [[context.VERTEX_SHADER, VERTEX], [context.FRAGMENT_SHADER, FRAGMENT]] as const) {
        const shader = context.createShader(type)!;
        context.shaderSource(shader, text);
        context.compileShader(shader);
        if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) throw new Error(context.getShaderInfoLog(shader) ?? "Shader failed");
        context.attachShader(program, shader);
      }
      context.linkProgram(program);
      if (!context.getProgramParameter(program, context.LINK_STATUS)) throw new Error("Program failed");
      context.useProgram(program);
      context.uniform1i(context.getUniformLocation(program, "uFrame"), 0);
      texture = context.createTexture();
      context.bindTexture(context.TEXTURE_2D, texture);
      for (const side of [context.TEXTURE_WRAP_S, context.TEXTURE_WRAP_T]) context.texParameteri(context.TEXTURE_2D, side, context.CLAMP_TO_EDGE);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
      context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
      context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, true);
      gl = context;
      return true;
    } catch {
      available = false;
      publish();
      return false;
    }
  };

  const draw = (): boolean => {
    const element = video();
    if (!element || !element.videoWidth || !element.videoHeight || element.readyState < 2 || !prepare() || !gl || !canvas) return false;
    if (canvas.width !== element.videoWidth || canvas.height !== element.videoHeight) { canvas.width = element.videoWidth; canvas.height = element.videoHeight; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, element);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  const sample = () => {
    const element = video();
    if (!element || element.videoWidth < 2 || element.videoHeight < 5 || element.readyState < 2) return;
    try {
      const width = Math.min(SAMPLE_W, element.videoWidth);
      const height = Math.min(SAMPLE_H, element.videoHeight);
      probe ??= document.createElement("canvas");
      if (probe.width !== width || probe.height !== height) { probe.width = width; probe.height = height; }
      const context = probe.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      // One source row per sampled row: scaling would blend the two half-pictures and hide the weave.
      context.imageSmoothingEnabled = false;
      context.drawImage(element, (element.videoWidth - width) >> 1, (element.videoHeight - height) >> 1, width, height, 0, 0, width, height);
      if (combShare(context.getImageData(0, 0, width, height).data, width, height) > COMB_LIMIT) { detected = true; publish(); }
    } catch { /* An unreadable frame is not evidence either way. */ }
  };

  const tick = (playing: boolean) => {
    if (mode === "auto" && !detected && (!playing || (playTicks++ % 8 === 0 && playTicks < 2400))) sample();
    if (state.active) draw();
  };

  const onStore = () => {
    const s = engine.store.get();
    const current = s.playbackFile ?? s.file;
    if (current !== media) { media = current; detected = false; playTicks = 0; lastFrame = -1; publish(); }
    if (s.status !== "ready" || s.seeking || s.switchingSource) return;
    if (s.frame === lastFrame && s.playing === wasPlaying && s.pictureRevision === lastPicture) return;
    lastPicture = s.pictureRevision;
    lastFrame = s.frame;
    wasPlaying = s.playing;
    tick(s.playing);
    // A paused seek can report done one compositor frame before the picture is readable.
    if (!s.playing && pending == null && typeof requestAnimationFrame === "function") pending = requestAnimationFrame(() => { pending = null; tick(false); });
  };
  const unsubscribe = engine.store.subscribe(onStore);

  return {
    get: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    setMode(next) {
      mode = next;
      try { storage?.setItem(MODE_KEY, next); } catch { /* Preference only. */ }
      publish();
      lastFrame = -1;
      onStore();
    },
    attach(next) {
      if (next === canvas) return;
      canvas = next; gl = null; texture = null;
      if (canvas) { canvas.style.display = state.active ? "" : "none"; lastFrame = -1; onStore(); }
    },
    source() { return state.active && draw() ? canvas : null; },
    dispose() { unsubscribe(); if (pending != null) cancelAnimationFrame(pending); listeners.clear(); canvas = null; gl = null; },
  };
}
