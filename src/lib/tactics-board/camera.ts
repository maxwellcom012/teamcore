/** Playback camera maths for the Tactics Board (display units = svg user units).
 * A camera is described by the world window it must show; `frameWindow` turns that window into
 * an svg transform `rotate(yaw, frame centre) translate(x y) scale(k)` that keeps the whole
 * window inside the frame, so touchlines and goal lines are never cut by a zoom or an orbit. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Pt2 { x: number; y: number }
export interface CamView { k: number; x: number; y: number; yaw: number }

/** Frame drawn by the svg. Vertical pitches get a dark apron on both sides (4:5) so a playback
 * camera can move along the pitch while both touchlines stay in shot. */
export function stageFrame(vb: Box): Box {
  if (vb.h <= vb.w) return vb;
  const w = Math.max(vb.w, vb.h * 0.8);
  return { x: vb.x - (w - vb.w) / 2, y: vb.y, w, h: vb.h };
}

/** Window of frame size / zoom centred on a point. */
export function windowAt(c: Pt2, zoom: number, frame: Box): Box {
  const w = frame.w / zoom, h = frame.h / zoom;
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

/** Grow the window to the frame aspect, optionally keep the full pitch width (vertical boards),
 * then keep it inside `limit` (the pitch plus its run-off) — centred on any axis it exceeds. */
export function boundWindow(win: Box, frame: Box, limit: Box, keepWidth: boolean): Box {
  const aspect = frame.w / frame.h;
  let w = win.w, h = win.h;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  if (keepWidth && w < limit.w) { h *= limit.w / w; w = limit.w; }
  const cx0 = win.x + win.w / 2, cy0 = win.y + win.h / 2;
  const ax = (c: number, size: number, lo: number, span: number) =>
    size >= span ? lo + span / 2 : Math.min(lo + span - size / 2, Math.max(lo + size / 2, c));
  const cx = ax(cx0, w, limit.x, limit.w), cy = ax(cy0, h, limit.y, limit.h);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** Transform that shows the whole window, rotated by yaw degrees, inside the frame. */
export function frameWindow(win: Box, frame: Box, yaw = 0): CamView {
  const t = (yaw * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
  const bw = win.w * c + win.h * s, bh = win.w * s + win.h * c;
  const k = Math.min(frame.w / bw, frame.h / bh);
  const fx = frame.x + frame.w / 2, fy = frame.y + frame.h / 2;
  return { k, x: fx - (win.x + win.w / 2) * k, y: fy - (win.y + win.h / 2) * k, yaw };
}

/** Where a world-display point lands on the frame under a camera view. */
export function applyView(v: CamView, frame: Box, p: Pt2): Pt2 {
  const q = { x: p.x * v.k + v.x, y: p.y * v.k + v.y };
  if (!v.yaw) return q;
  const t = (v.yaw * Math.PI) / 180, fx = frame.x + frame.w / 2, fy = frame.y + frame.h / 2;
  const dx = q.x - fx, dy = q.y - fy;
  return { x: fx + dx * Math.cos(t) - dy * Math.sin(t), y: fy + dx * Math.sin(t) + dy * Math.cos(t) };
}

export const ORBIT_DEG = 12;
/** Cinematic orbit: one smooth sweep from -amp to +amp degrees across the whole animation. */
export function orbitYaw(t: number, duration: number, amp = ORBIT_DEG): number {
  if (!(duration > 0)) return 0;
  const u = Math.min(1, Math.max(0, t / duration));
  return -amp * Math.cos(Math.PI * u);
}
