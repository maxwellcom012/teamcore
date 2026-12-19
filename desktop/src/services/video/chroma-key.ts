import type { PlayerForegroundProvider } from "../../core/contracts";
import { buildPitchModel, DEFAULT_SENSITIVITY, edgeRamp, genericPitchModel, LUT_SIZE, type PitchModel, type PitchSample } from "./pitch-model";

export interface ChromaKeySettings {
  readonly enabled: boolean;
  /** This pitch as read from the video; null = generic green rule. */
  readonly pitch: PitchSample | null;
  /** Share of the pitch area removed (0.9 .. 0.995). */
  readonly sensitivity: number;
  /** Width of the feathered player edge (0.06 .. 0.6). */
  readonly softness: number;
  /** Neighbourhood clean-up radius in pixels: 0 off, 1 or 2. */
  readonly cleanup: number;
}

export const DEFAULT_CHROMA_KEY: ChromaKeySettings = {
  enabled: false,
  pitch: null,
  sensitivity: DEFAULT_SENSITIVITY,
  softness: 0.28,
  cleanup: 1,
};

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

/** Pass 1: keep amount of every pixel, straight from the pitch table. */
const MATTE_SHADER = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrame;
uniform sampler3D uModel;
void main() {
  float keep = texture(uModel, texture(uFrame, vUv).rgb).r;
  outColor = vec4(keep, keep, keep, 1.0);
}`;

/** Pass 2: neighbourhood average + edge ramp, then the frame with the pitch made transparent. */
const COMPOSE_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrame;
uniform sampler2D uMatte;
uniform vec2 uTexel;
uniform int uRadius;
uniform vec2 uRamp;
void main() {
  float sum = 0.0;
  float count = 0.0;
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      if (abs(dx) > uRadius || abs(dy) > uRadius) continue;
      sum += texture(uMatte, vUv + vec2(float(dx), float(dy)) * uTexel).r;
      count += 1.0;
    }
  }
  float alpha = clamp((sum / count - uRamp.x) / max(0.0001, uRamp.y - uRamp.x), 0.0, 1.0);
  // Premultiplied: a removed pixel adds nothing to the picture underneath.
  outColor = vec4(texture(uFrame, vUv).rgb * alpha, alpha);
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

/**
 * GPU pitch isolation: the original frame with the pitch made transparent. The
 * editor paints it between ground and above-player drawings, so marks sit on
 * the grass and behind bodies. The video picture itself is never recoloured.
 */
export function createChromaKeyForeground(
  getSource: () => CanvasImageSource | null,
  getSettings: () => ChromaKeySettings,
): PlayerForegroundProvider {
  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let mattePass: WebGLProgram | null = null;
  let composePass: WebGLProgram | null = null;
  let frameTexture: WebGLTexture | null = null;
  let matteTexture: WebGLTexture | null = null;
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
    if (composePass) return true;
    if (failure) return false;
    try {
      canvas = document.createElement("canvas");
      gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
      if (!gl) throw new Error("WebGL2 is unavailable");
      mattePass = link(gl, MATTE_SHADER);
      const compose = link(gl, COMPOSE_SHADER);
      frameTexture = plane(gl);
      matteTexture = plane(gl);
      modelTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, modelTexture);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, side, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      framebuffer = gl.createFramebuffer();
      composePass = compose;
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
      if (!source || size.width < 1 || size.height < 1 || !initialise() || !canvas || !gl || !mattePass || !composePass) return null;
      // Work at the video's own resolution so distant players keep their edges.
      const native = source as { videoWidth?: number; videoHeight?: number };
      const scale = native.videoWidth && native.videoHeight ? Math.min(1, 1920 / native.videoWidth) : 0;
      const width = Math.max(1, Math.round(scale ? native.videoWidth! * scale : size.width));
      const height = Math.max(1, Math.round(scale ? native.videoHeight! * scale : size.height));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const settings = getSettings();
      const model = modelFor(settings);

      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (uploaded !== model) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_3D, modelTexture);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, LUT_SIZE, LUT_SIZE, LUT_SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, model.alpha);
        uploaded = model;
      }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, frameTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, modelTexture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, matteTexture);
      if (matteSize !== `${width}x${height}`) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        matteSize = `${width}x${height}`;
      }
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, matteTexture, 0);
      gl.useProgram(mattePass);
      gl.uniform1i(gl.getUniformLocation(mattePass, "uFrame"), 0);
      gl.uniform1i(gl.getUniformLocation(mattePass, "uModel"), 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(composePass);
      const [low, high] = edgeRamp(settings.softness);
      gl.uniform1i(gl.getUniformLocation(composePass, "uFrame"), 0);
      gl.uniform1i(gl.getUniformLocation(composePass, "uMatte"), 2);
      gl.uniform2f(gl.getUniformLocation(composePass, "uTexel"), 1 / width, 1 / height);
      gl.uniform1i(gl.getUniformLocation(composePass, "uRadius"), Math.min(2, Math.max(0, Math.round(settings.cleanup))));
      gl.uniform2f(gl.getUniformLocation(composePass, "uRamp"), low, high);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.finish();
      return canvas;
    },
  };
}
