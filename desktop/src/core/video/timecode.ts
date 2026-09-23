/**
 * Frame-accurate time math. Pure functions so the engine, the telestration
 * layer and the future FFmpeg processor all agree on frame numbers.
 */

/** Frame rates broadcast and camera footage actually uses. */
export const COMMON_FRAME_RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;

/** Tolerance so a time that sits exactly on a frame boundary is not read as the previous frame. */
const BOUNDARY_EPS = 1e-4;

export function frameAt(timeSeconds: number, fps: number): number {
  if (!Number.isFinite(timeSeconds) || timeSeconds <= 0 || fps <= 0) return 0;
  return Math.floor(timeSeconds * fps + BOUNDARY_EPS);
}

/**
 * Seek target for a frame. Aiming at the middle of the frame interval avoids
 * decoders landing on the neighbouring frame because of rounding.
 */
export function timeOfFrame(frame: number, fps: number): number {
  return (Math.max(0, Math.floor(frame)) + 0.5) / fps;
}

export function frameCount(durationSeconds: number, fps: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  return Math.max(1, Math.round(durationSeconds * fps));
}

export function clampTime(timeSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(timeSeconds)) return 0;
  const max = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : timeSeconds;
  return Math.min(Math.max(0, timeSeconds), max);
}

/** Last frame that can be shown, so stepping never runs past the end. */
export function clampFrame(frame: number, durationSeconds: number, fps: number): number {
  const total = frameCount(durationSeconds, fps);
  return Math.min(Math.max(0, Math.floor(frame)), Math.max(0, total - 1));
}

/** Snaps a measured rate (e.g. 24.97) to the nearest real-world rate. */
export function snapFrameRate(measured: number): number | null {
  if (!Number.isFinite(measured) || measured <= 0) return null;
  let best: number = COMMON_FRAME_RATES[0];
  for (const rate of COMMON_FRAME_RATES) {
    if (Math.abs(rate - measured) < Math.abs(best - measured)) best = rate;
  }
  return Math.abs(best - measured) / best < 0.04 ? best : null;
}

/** HH:MM:SS:FF, the notation video editors use. */
export function formatTimecode(timeSeconds: number, fps: number): string {
  const safe = Math.max(0, Number.isFinite(timeSeconds) ? timeSeconds : 0);
  const whole = Math.floor(safe + BOUNDARY_EPS);
  const nominal = Math.max(1, Math.round(fps));
  const ff = Math.min(nominal - 1, frameAt(safe - whole, fps));
  const hh = Math.floor(whole / 3600);
  const mm = Math.floor((whole % 3600) / 60);
  const ss = whole % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

/** MM:SS for timeline labels. */
export function formatClock(timeSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(timeSeconds) ? timeSeconds : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mmss = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
}
