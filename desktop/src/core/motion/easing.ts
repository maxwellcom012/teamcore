/** Easing curves of the motion engine. Pure and deterministic: the same input always gives the same output. */
export type EasingKind = "linear" | "easeIn" | "easeOut" | "easeInOut" | "smooth" | "bezier";
export interface EasingSpec {
  readonly kind: EasingKind;
  /** Control points x1, y1, x2, y2 of a cubic Bézier (only for kind "bezier"). */
  readonly bezier?: readonly [number, number, number, number];
}
export const EASINGS: ReadonlyArray<{ id: EasingKind; label: string }> = [
  { id: "linear", label: "Linear" },
  { id: "easeIn", label: "Ease in" },
  { id: "easeOut", label: "Ease out" },
  { id: "easeInOut", label: "Ease in-out" },
  { id: "smooth", label: "Smooth" },
  { id: "bezier", label: "Cubic Bézier" },
];
export const DEFAULT_BEZIER: readonly [number, number, number, number] = [0.25, 0.1, 0.25, 1];
export const LINEAR: EasingSpec = { kind: "linear" };
export const EASE_OUT: EasingSpec = { kind: "easeOut" };
export const EASE_IN_OUT: EasingSpec = { kind: "easeInOut" };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** y of the cubic Bézier (0,0) (x1,y1) (x2,y2) (1,1) at horizontal position x; solved by bisection, no randomness. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  const ax = clamp01(x1), bx = clamp01(x2);
  const at = (a: number, b: number, t: number) => { const u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t; };
  let low = 0, high = 1;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (at(ax, bx, mid) < x) low = mid; else high = mid;
  }
  return at(y1, y2, (low + high) / 2);
}

export function ease(spec: EasingSpec | undefined, progress: number): number {
  const p = clamp01(progress);
  if (p === 0 || p === 1) return p;
  switch (spec?.kind) {
    case "easeIn": return p * p * p;
    case "easeOut": return 1 - (1 - p) ** 3;
    case "easeInOut": return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
    case "smooth": return p * p * p * (p * (p * 6 - 15) + 10);
    case "bezier": { const [x1, y1, x2, y2] = spec.bezier ?? DEFAULT_BEZIER; return cubicBezier(x1, y1, x2, y2, p); }
    default: return p;
  }
}

export function validEasing(value: unknown): EasingSpec {
  const raw = value as Partial<EasingSpec> | null | undefined;
  const kind = EASINGS.some((e) => e.id === raw?.kind) ? raw!.kind! : "linear";
  if (kind !== "bezier") return { kind };
  const b = Array.isArray(raw?.bezier) && raw!.bezier!.length === 4 && raw!.bezier!.every((n) => Number.isFinite(n)) ? raw!.bezier! : DEFAULT_BEZIER;
  return { kind, bezier: [clamp01(b[0]), b[1], clamp01(b[2]), b[3]] };
}
