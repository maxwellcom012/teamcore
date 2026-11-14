/** Broadcast (tilted) view: inverse of CSS `perspective: P` + `rotateX(deg)` about the element centre.
 * Given a screen offset (sx, sy) from the projected centre, returns the untransformed local offset. */
export const BROADCAST_TILT_DEG = 28;
export const BROADCAST_PERSPECTIVE = 1600;

export function unprojectTilt(sx: number, sy: number, deg = BROADCAST_TILT_DEG, P = BROADCAST_PERSPECTIVE) {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const v = (sy * P) / (P * c + sy * s);
  const u = (sx * (P - v * s)) / P;
  return { u, v };
}

/** Forward projection (for tests / overlays). */
export function projectTilt(u: number, v: number, deg = BROADCAST_TILT_DEG, P = BROADCAST_PERSPECTIVE) {
  const t = (deg * Math.PI) / 180, k = P / (P - v * Math.sin(t));
  return { sx: u * k, sy: v * Math.cos(t) * k };
}
