import type { PlayerForegroundProvider } from "../../core/contracts";

export interface ChromaKeySettings {
  readonly enabled: boolean;
  /** Minimum green-channel excess over red/blue, in normalized RGB units. */
  readonly threshold: number;
  /** Width of the feathered transition, in normalized RGB units. */
  readonly softness: number;
  /** Grass colour sampled from this pitch (0..1 RGB); null = generic green rule. */
  readonly keyColor: readonly [number, number, number] | null;
  /** How far a colour may differ from the sampled grass and still be removed. */
  readonly tolerance: number;
}

export const DEFAULT_CHROMA_KEY: ChromaKeySettings = {
  enabled: false,
  threshold: 0.045,
  softness: 0.085,
  keyColor: null,
  tolerance: 0.06,
};

type Rgb = readonly [number, number, number];
const luma = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const cb = (c: Rgb) => -0.169 * c[0] - 0.331 * c[1] + 0.5 * c[2];
const cr = (c: Rgb) => 0.5 * c[0] - 0.419 * c[1] - 0.081 * c[2];

/**
 * Sampled-grass key: compares colour (not brightness) with the sampled pitch,
 * scaling the reference with brightness so shaded and sunlit grass both key.
 * Returns how much of the pixel is kept (1 = player, 0 = grass).
 */
export function sampledForegroundAlpha(pixel: Rgb, key: Rgb, tolerance: number, softness: number): number {
  const scale = Math.min(1.6, Math.max(0.4, luma(pixel) / Math.max(0.00001, luma(key))));
  const d = Math.hypot(cb(pixel) - cb(key) * scale, cr(pixel) - cr(key) * scale);
  return smoothstep(tolerance, tolerance + Math.max(0.005, softness), d);
}

/**
 * Finds this pitch's grass colour: the median of the green-dominant pixels of a
 * frame (RGBA bytes). Null when too little of the frame is grass to trust it.
 */
export function sampleGrassColor(rgba: Uint8ClampedArray | Uint8Array): [number, number, number] | null {
  const reds: number[] = [], greens: number[] = [], blues: number[] = [];
  const total = Math.floor(rgba.length / 4);
  for (let i = 0; i < total; i += 1) {
    const r = rgba[i * 4]!, g = rgba[i * 4 + 1]!, b = rgba[i * 4 + 2]!;
    if (g > r * 1.08 && g > b * 1.08 && g > 40) { reds.push(r); greens.push(g); blues.push(b); }
  }
  if (!total || reds.length / total < 0.15) return null;
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]! / 255;
  return [median(reds), median(greens), median(blues)];
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / Math.max(0.00001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Same maths as the GPU shader, kept pure so edge behaviour is testable. */
export function chromaForegroundAlpha(
  red: number,
  green: number,
  blue: number,
  settings: Pick<ChromaKeySettings, "threshold" | "softness"> = DEFAULT_CHROMA_KEY,
): number {
  const maxOther = Math.max(red, blue);
  const excess = green - maxOther;
  const dominance = green / Math.max(0.00001, maxOther);
  const keyed = smoothstep(settings.threshold, settings.threshold + settings.softness, excess)
    * smoothstep(1.01, 1.12, dominance);
  return 1 - keyed;
}

const VERTEX_SHADER = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrame;
uniform float uThreshold;
uniform float uSoftness;
uniform float uSampled;
uniform vec3 uKey;
uniform float uTolerance;
float lumaOf(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec2 chromaOf(vec3 c) { return vec2(dot(c, vec3(-0.169, -0.331, 0.5)), dot(c, vec3(0.5, -0.419, -0.081))); }
float smoothUnit(float a, float b, float v) {
  float t = clamp((v - a) / max(0.00001, b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
void main() {
  vec4 source = texture(uFrame, vUv);
  float maxOther = max(source.r, source.b);
  float excess = source.g - maxOther;
  float dominance = source.g / max(0.00001, maxOther);
  float keyed = smoothUnit(uThreshold, uThreshold + uSoftness, excess)
    * smoothUnit(1.01, 1.12, dominance);
  if (uSampled > 0.5) {
    float scale = clamp(lumaOf(source.rgb) / max(0.00001, lumaOf(uKey)), 0.4, 1.6);
    float d = distance(chromaOf(source.rgb), chromaOf(uKey) * scale);
    keyed = 1.0 - smoothUnit(uTolerance, uTolerance + uSoftness, d);
  }
  // Suppress green fringe only in the feathered edge; player colours stay intact.
  float edge = keyed * (1.0 - keyed) * 4.0;
  source.g = mix(source.g, min(source.g, maxOther * 1.08), edge);
  outColor = vec4(source.rgb, source.a * (1.0 - keyed));
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create chroma-key shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader) ?? "Unknown shader error";
    gl.deleteShader(shader);
    throw new Error(reason);
  }
  return shader;
}

/**
 * GPU chroma key: the original frame with grass made transparent. The editor
 * paints this between ground and above-player annotations, so tactical marks
 * appear on the grass and behind bodies without uploading a single frame.
 */
export function createChromaKeyForeground(
  getSource: () => CanvasImageSource | null,
  getSettings: () => ChromaKeySettings,
): PlayerForegroundProvider {
  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  let texture: WebGLTexture | null = null;
  let failure: string | null = null;

  const initialise = (): boolean => {
    if (program) return true;
    if (failure) return false;
    try {
      canvas = document.createElement("canvas");
      gl = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        antialias: false,
      });
      if (!gl) throw new Error("WebGL2 is unavailable");
      const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      program = gl.createProgram();
      if (!program) throw new Error("Could not create chroma-key program");
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? "Could not link chroma-key program");
      }
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.useProgram(program);
      gl.uniform1i(gl.getUniformLocation(program, "uFrame"), 0);
      return true;
    } catch (cause) {
      failure = cause instanceof Error ? cause.message : String(cause);
      return false;
    }
  };

  return {
    id: "gpu-grass-chroma-key",
    get available() { return initialise(); },
    get reason() {
      return failure;
    },
    async foregroundAt(_clock, size) {
      const source = getSource();
      if (!source || size.width < 1 || size.height < 1 || !initialise() || !canvas || !gl || !program) return null;
      canvas.width = Math.max(1, Math.round(size.width));
      canvas.height = Math.max(1, Math.round(size.height));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
      const settings = getSettings();
      gl.useProgram(program);
      gl.uniform1f(gl.getUniformLocation(program, "uThreshold"), settings.threshold);
      gl.uniform1f(gl.getUniformLocation(program, "uSoftness"), Math.max(0.005, settings.softness));
      const key = settings.keyColor;
      gl.uniform1f(gl.getUniformLocation(program, "uSampled"), key ? 1 : 0);
      gl.uniform3f(gl.getUniformLocation(program, "uKey"), key?.[0] ?? 0, key?.[1] ?? 1, key?.[2] ?? 0);
      gl.uniform1f(gl.getUniformLocation(program, "uTolerance"), settings.tolerance);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.finish();
      return canvas;
    },
  };
}
