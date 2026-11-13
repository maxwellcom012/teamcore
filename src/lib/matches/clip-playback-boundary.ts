/** Playback-only boundary: never changes tagged times or saved playlist trims. */
export class ClipPlaybackBoundary {
  private endMs = 0;

  arm(endMs: number) {
    this.endMs = Number.isFinite(endMs) ? Math.max(0, endMs) : 0;
  }

  release() {
    this.endMs = 0;
  }

  resume(positionMs: number) {
    if (this.endMs > 0 && positionMs >= this.endMs) this.release();
  }

  stopAt(positionMs: number): number | null {
    if (this.endMs <= 0 || positionMs < this.endMs) return null;
    const endMs = this.endMs;
    this.release();
    return endMs;
  }
}

export function clampPlaybackMs(positionMs: number, durationMs: number): number {
  if (!Number.isFinite(positionMs)) return 0;
  return Math.min(Math.max(0, positionMs), Math.max(0, durationMs));
}