import type { PlayerForegroundProvider } from "../../core/contracts";
import { buildPitchModel, DEFAULT_SENSITIVITY, edgeRamp, genericPitchModel, GROW_STEPS, LUT_SIZE, MATTE_SCALE, modelTexels, SEED_RADIUS, seedShare, type PitchModel, type PitchSample } from "./pitch-model";

export interface ChromaKeySettings {
  readonly enabled: boolean;
  /** This pitch as read from the video; null = generic green rule. */
  readonly pitch: PitchSample | null;
  /** Share of the pitch area removed (0.9 .. 0.995). */
  readonly sensitivity: number;
  /** Width of the feathered player edge (0.06 .. 0.6). */
  readonly softness: number;
  /** Speck removal: 0 off, 1 normal, 2 strong. */
  readonly cleanup: number;
  /** Pixels shaved off every player edge to remove a grass-coloured rim (0..2). */
  readonly tighten: number;
  /** Green reflection removed only on semi-transparent edges, 0..1. */
  readonly despill: number;
}

export const DEFAULT_CHROMA_KEY: ChromaKeySettings = {
  enabled: false,
  pitch: null,
  sensitivity: DEFAULT_SENSITIVITY,
  softness: 0.28,
  cleanup: 1,
  tighten: 0,
  despill: 0.5,
};

/** JSON turns typed histograms into indexed objects. Restore them before preview/export reuse. */
export function restorePitchSample(value: unknown): PitchSample | null {
  if (!value || typeof value !== "object") return null;
  const sample = value as { pixels?: unknown; histogram?: unknown };
  if (typeof sample.pixels !== "number" || !Number.isFinite(sample.pixels) || sample.pixels < 2000 || !sample.histogram || typeof sample.histogram !== "object") return null;
  const bins = sample.histogram as Record<number, unknown>;
  const histogram = new Float32Array(LUT_SIZE ** 3);
  let total = 0;
  for (let i = 0; i < histogram.length; i += 1) {
    const count = bins[i];
    if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return null;
    histogram[i] = count;
    total += count;
  }
  return total > 0 ? { pixels: sample.pixels, histogram } : null;
}

let cached: { pitch: PitchSample; sensitivity: number; model: PitchModel } | null = null;
/** The keep-table for these settings (rebuilt only when the pitch or sensitivity changes). */
export function modelFor(settings: Pick<ChromaKeySettings, "pitch" | "sensitivity">): PitchModel {
  if (!settings.pitch) return genericPitchModel();
  if (cached && cached.pitch === settings.pitch && cached.sensitivity === settings.sensitivity) return cached.model;
  cached = { pitch: settings.pitch, sensitivity: settings.sensitivity, model: buildPitchModel(settings.pitch, settings.sensitivity) };
  return cached.model;
}

const VERTEX_SHADER = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Step 1: every pixel's two keep amounts from the pitch table (red = certain, green = generous). */
const MATTE_SHADER = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrame;
uniform sampler3D uModel;
void main() {
  outColor = vec4(texture(uModel, texture(uFrame, vUv).rgb).rg, 0.0, 1.0);
}`;

/** Step 2: a certain pixel with too few certain pixels around it is a speck of grass, not a player. */
const SEED_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMatte;
uniform vec2 uTexel;
uniform float uShare;
void main() {
  vec4 here = texture(uMatte, vUv);
  float sum = 0.0;
  for (int dy = -${SEED_RADIUS}; dy <= ${SEED_RADIUS}; dy++) {
    for (int dx = -${SEED_RADIUS}; dx <= ${SEED_RADIUS}; dx++) {
      sum += texture(uMatte, vUv + vec2(float(dx), float(dy)) * uTexel).r;
    }
  }
  float support = sum / ${(2 * SEED_RADIUS + 1) ** 2}.0;
  float certain = uShare > 0.0 ? min(here.r, step(uShare, support)) : here.r;
  outColor = vec4(certain, here.g, 0.0, 1.0);
}`;

/** Step 3 (repeated): a player grows into touching colours that are unusual for the pitch (head, legs, boots). */
const GROW_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMatte;
uniform vec2 uTexel;
void main() {
  vec4 here = texture(uMatte, vUv);
  float around = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      around = max(around, texture(uMatte, vUv + vec2(float(dx), float(dy)) * uTexel).r);
    }
  }
  outColor = vec4(max(here.r, min(around, here.g)), here.g, 0.0, 1.0);
}`;

/** Step 4 (optional): shave one pixel off every edge. */
const TIGHTEN_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uMatte;
uniform vec2 uTexel;
void main() {
  vec4 here = texture(uMatte, vUv);
  float least = 1.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      least = min(least, texture(uMatte, vUv + vec2(float(dx), float(dy)) * uTexel).r);
    }
  }
  outColor = vec4(least, here.g, 0.0, 1.0);
}`;

/** Step 5: feather the edge, then the frame with the pitch made transparent. */
const COMPOSE_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrame;
uniform sampler2D uMatte;
uniform vec2 uTexel;
uniform vec2 uRamp;
uniform float uDespill;
void main() {
  float sum = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      sum += texture(uMatte, vUv + vec2(float(dx), float(dy)) * uTexel).r;
    }
  }
  float alpha = clamp((sum / 9.0 - uRamp.x) / max(0.0001, uRamp.y - uRamp.x), 0.0, 1.0);
  // Premultiplied: a removed pixel adds nothing to the picture underneath.
  vec3 color = texture(uFrame, vUv).rgb;
  float spill = max(color.g - (color.r + color.b) * 0.5, 0.0);
  color.g -= spill * uDespill * 4.0 * alpha * (1.0 - alpha);
  outColor = vec4(color * alpha, alpha);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create isolation shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader) ?? "Unknown shader error";
    gl.deleteShader(shader);
    throw new Error(reason);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create isolation program");
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Could not link isolation program");
  return program;
}

interface Passes {
  readonly matte: WebGLProgram;
  readonly seed: WebGLProgram;
  readonly grow: WebGLProgram;
  readonly tighten: WebGLProgram;
  readonly compose: WebGLProgram;
}

/**
 * GPU pitch isolation: the original frame with the pitch made transparent. The
 * editor paints it between ground and above-player drawings, so marks sit on
 * the grass and behind bodies. The video picture itself is never recoloured.
 * The matte steps are the ones in pitch-model's refineMatte.
 */
export function createChromaKeyForeground(
  getSource: () => CanvasImageSource | null,
  getSettings: () => ChromaKeySettings,
): PlayerForegroundProvider {
  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let passes: Passes | null = null;
  let frameTexture: WebGLTexture | null = null;
  let work: [WebGLTexture | null, WebGLTexture | null] = [null, null];
  let modelTexture: WebGLTexture | null = null;
  let framebuffer: WebGLFramebuffer | null = null;
  let uploaded: PitchModel | null = null;
  let matteSize = "";
  let failure: string | null = null;

  const plane = (context: WebGL2RenderingContext) => {
    const texture = context.createTexture();
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.LINEAR);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
    return texture;
  };

  const initialise = (): boolean => {
    if (passes) return true;
    if (failure) return false;
    try {
      canvas = document.createElement("canvas");
      gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
      if (!gl) throw new Error("WebGL2 is unavailable");
      const built: Passes = { matte: link(gl, MATTE_SHADER), seed: link(gl, SEED_SHADER), grow: link(gl, GROW_SHADER), tighten: link(gl, TIGHTEN_SHADER), compose: link(gl, COMPOSE_SHADER) };
      frameTexture = plane(gl);
      work = [plane(gl), plane(gl)];
      modelTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, modelTexture);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, side, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      framebuffer = gl.createFramebuffer();
      passes = built;
      return true;
    } catch (cause) {
      failure = cause instanceof Error ? cause.message : String(cause);
      return false;
    }
  };

  return {
    id: "gpu-pitch-isolation",
    get available() { return initialise(); },
    get reason() { return failure; },
    async foregroundAt(_clock, size) {
      const source = getSource();
      if (!source || size.width < 1 || size.height < 1 || !initialise() || !canvas || !gl || !passes) return null;
      const context = gl;
      // Work at the video's own resolution so distant players keep their edges.
      // A video reports videoWidth; the cleaned interlaced picture is a canvas of the same native size.
      const sized = source as { videoWidth?: number; videoHeight?: number; width?: unknown; height?: unknown };
      const nativeWidth = sized.videoWidth ?? (typeof sized.width === "number" ? sized.width : 0);
      const nativeHeight = sized.videoHeight ?? (typeof sized.height === "number" ? sized.height : 0);
      const scale = nativeWidth && nativeHeight ? Math.min(1, 1920 / nativeWidth) : 0;
      const width = Math.max(1, Math.round(scale ? nativeWidth * scale : size.width));
      const height = Math.max(1, Math.round(scale ? nativeHeight * scale : size.height));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const matteWidth = Math.max(2, Math.round((width * MATTE_SCALE) / 2) * 2);
      const matteHeight = Math.max(2, Math.round((height * MATTE_SCALE) / 2) * 2);
      const settings = getSettings();
      const model = modelFor(settings);

      context.pixelStorei(context.UNPACK_ALIGNMENT, 1);
      if (uploaded !== model) {
        context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
        context.bindTexture(context.TEXTURE_3D, modelTexture);
        context.texImage3D(context.TEXTURE_3D, 0, context.RG8, LUT_SIZE, LUT_SIZE, LUT_SIZE, 0, context.RG, context.UNSIGNED_BYTE, modelTexels(model));
        uploaded = model;
      }
      context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, true);
      context.activeTexture(context.TEXTURE0);
      context.bindTexture(context.TEXTURE_2D, frameTexture);
      context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, source as TexImageSource);
      context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
      context.activeTexture(context.TEXTURE1);
      context.bindTexture(context.TEXTURE_3D, modelTexture);
      context.activeTexture(context.TEXTURE2);
      if (matteSize !== `${matteWidth}x${matteHeight}`) {
        for (const texture of work) {
          context.bindTexture(context.TEXTURE_2D, texture);
          context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, matteWidth, matteHeight, 0, context.RGBA, context.UNSIGNED_BYTE, null);
        }
        matteSize = `${matteWidth}x${matteHeight}`;
      }
      context.disable(context.BLEND);

      // Each matte step reads one work texture and writes the other.
      let latest = -1;
      const step = (program: WebGLProgram, uniforms?: (program: WebGLProgram) => void) => {
        const target = latest === 0 ? 1 : 0;
        context.bindFramebuffer(context.FRAMEBUFFER, framebuffer);
        context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, work[target]!, 0);
        context.viewport(0, 0, matteWidth, matteHeight);
        context.useProgram(program);
        context.activeTexture(context.TEXTURE2);
        context.bindTexture(context.TEXTURE_2D, latest < 0 ? null : work[latest]!);
        context.uniform1i(context.getUniformLocation(program, "uFrame"), 0);
        context.uniform1i(context.getUniformLocation(program, "uModel"), 1);
        context.uniform1i(context.getUniformLocation(program, "uMatte"), 2);
        context.uniform2f(context.getUniformLocation(program, "uTexel"), 1 / matteWidth, 1 / matteHeight);
        uniforms?.(program);
        context.drawArrays(context.TRIANGLES, 0, 3);
        latest = target;
      };
      step(passes.matte);
      const share = seedShare(settings.cleanup);
      step(passes.seed, (program) => context.uniform1f(context.getUniformLocation(program, "uShare"), share));
      for (let i = 0; i < GROW_STEPS; i += 1) step(passes.grow);
      for (let i = 0; i < Math.min(2, Math.max(0, Math.round(settings.tighten))); i += 1) step(passes.tighten);

      context.bindFramebuffer(context.FRAMEBUFFER, null);
      context.viewport(0, 0, width, height);
      context.clearColor(0, 0, 0, 0);
      context.clear(context.COLOR_BUFFER_BIT);
      context.useProgram(passes.compose);
      context.activeTexture(context.TEXTURE2);
      context.bindTexture(context.TEXTURE_2D, work[latest]!);
      const [low, high] = edgeRamp(settings.softness);
      context.uniform1i(context.getUniformLocation(passes.compose, "uFrame"), 0);
      context.uniform1i(context.getUniformLocation(passes.compose, "uMatte"), 2);
      context.uniform2f(context.getUniformLocation(passes.compose, "uTexel"), 1 / matteWidth, 1 / matteHeight);
      context.uniform2f(context.getUniformLocation(passes.compose, "uRamp"), low, high);
      context.uniform1f(context.getUniformLocation(passes.compose, "uDespill"), Math.min(1, Math.max(0, settings.despill)));
      context.drawArrays(context.TRIANGLES, 0, 3);
      context.finish();
      return canvas;
    },
  };
}
