// Event seek lifecycle for clip playback.
//
// Why this exists: clicking an event used to mount a fresh <video>, and any
// aborted range request was treated as a fatal error that called load(),
// which resets the element to 00:00 and restarts the download from byte 0.
// This controller owns one long-lived media element instead:
//   same source  -> only currentTime changes (no load(), no src assignment)
//   new source   -> src assigned exactly once, then metadata, then seek
// Recoverable media noise (abort, interrupted seek, buffering stall) never
// reloads the element and never resets the position.

export type SeekPhase = "idle" | "seeking" | "ready" | "playing" | "error";

/** Minimal media surface — HTMLVideoElement satisfies it; tests use a fake. */
export interface SeekableMedia {
  src: string;
  currentTime: number;
  duration: number;
  readyState: number;
  paused: boolean;
  preload?: string;
  load(): void;
  play(): Promise<void> | void;
  pause(): void;
  addEventListener(type: string, listener: (ev?: unknown) => void): void;
  removeEventListener(type: string, listener: (ev?: unknown) => void): void;
}

export interface SeekRequest {
  /** Absolute media URL for this event. */
  url: string;
  /** Exact target position in ms — never interpolated or rounded here. */
  targetMs: number;
  /** Start playing once the seek has landed. */
  autoplay?: boolean;
}

export type SeekOutcome =
  | { status: "landed"; positionMs: number }
  | { status: "playing"; positionMs: number }
  | { status: "stale" }
  | { status: "error"; message: string };

export interface MediaErrorVerdict {
  fatal: boolean;
  /** User-facing text, only for fatal failures. */
  message: string | null;
}

export const MEDIA_ERR_ABORTED = 1;
export const MEDIA_ERR_NETWORK = 2;
export const MEDIA_ERR_DECODE = 3;
export const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

/** True when the element must point at a different file. */
export function needsSourceChange(currentSrc: string | null | undefined, nextUrl: string): boolean {
  if (!nextUrl) return false;
  if (!currentSrc) return true;
  return currentSrc !== nextUrl;
}

/**
 * Classifies a media error. Aborts and seek/source interruptions are normal
 * coordination events, so they are recoverable and must not reload anything.
 */
export function classifyMediaError(
  code: number | undefined,
  context: { seeking: boolean; switchingSource: boolean; hasData: boolean },
): MediaErrorVerdict {
  if (code === MEDIA_ERR_SRC_NOT_SUPPORTED) {
    return { fatal: true, message: "This video format is not supported on this device." };
  }
  if (code === MEDIA_ERR_DECODE) {
    return { fatal: true, message: "This video could not be decoded on this device." };
  }
  if (code === MEDIA_ERR_ABORTED) return { fatal: false, message: null };
  if (code === MEDIA_ERR_NETWORK) {
    // A network error raised while seeking or swapping source is the browser
    // cancelling an in-flight range request — recoverable, keep the position.
    if (context.seeking || context.switchingSource || context.hasData) {
      return { fatal: false, message: null };
    }
    return {
      fatal: true,
      message: "The video connection dropped — tap Play to try again.",
    };
  }
  return { fatal: false, message: null };
}

function clampSeconds(media: SeekableMedia, targetMs: number): number {
  const seconds = Math.max(0, targetMs) / 1000;
  return Number.isFinite(media.duration) && media.duration > 0
    ? Math.min(seconds, media.duration)
    : seconds;
}

function waitForEvent(
  media: SeekableMedia,
  types: string[],
  timeoutMs: number,
): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: string | null) => {
      if (settled) return;
      settled = true;
      for (const type of types) media.removeEventListener(type, handlers[type]!);
      if (timer !== null) clearTimeout(timer);
      resolve(value);
    };
    const handlers: Record<string, () => void> = {};
    for (const type of types) {
      handlers[type] = () => done(type);
      media.addEventListener(type, handlers[type]!);
    }
    const timer =
      timeoutMs > 0
        ? setTimeout(() => done(null), timeoutMs)
        : null;
  });
}

export interface SeekControllerOptions {
  /** Upper bound for waiting on metadata / seeked before giving up waiting. */
  waitTimeoutMs?: number;
  /** Buffer more aggressively once an analyst actually asks for a clip. */
  preloadOnDemand?: string;
  onPhaseChange?: (phase: SeekPhase) => void;
}

export class VideoSeekController {
  readonly stats = { loadCalls: 0, sourceAssignments: 0, seeks: 0, playCalls: 0 };

  private media: SeekableMedia;
  private options: SeekControllerOptions;
  private activeId = 0;
  private phaseValue: SeekPhase = "idle";
  private switchingSource = false;

  constructor(media: SeekableMedia, options: SeekControllerOptions = {}) {
    this.media = media;
    this.options = options;
  }

  get phase(): SeekPhase {
    return this.phaseValue;
  }

  /** Newest request id — stale seeks compare against this. */
  get currentRequestId(): number {
    return this.activeId;
  }

  isSeeking(): boolean {
    return this.phaseValue === "seeking";
  }

  isSwitchingSource(): boolean {
    return this.switchingSource;
  }

  private setPhase(phase: SeekPhase) {
    if (this.phaseValue === phase) return;
    this.phaseValue = phase;
    this.options.onPhaseChange?.(phase);
  }

  /** Later clicks win: the previous request stops mattering immediately. */
  cancelPending() {
    this.activeId += 1;
  }

  async requestSeek(request: SeekRequest): Promise<SeekOutcome> {
    const id = ++this.activeId;
    const media = this.media;
    const stale = () => this.activeId !== id;
    this.setPhase("seeking");

    if (needsSourceChange(media.src, request.url)) {
      this.switchingSource = true;
      media.src = request.url;
      this.stats.sourceAssignments += 1;
      if (this.options.preloadOnDemand) media.preload = this.options.preloadOnDemand;
    } else if (this.options.preloadOnDemand && media.preload !== this.options.preloadOnDemand) {
      // Same file already attached: never reassign src, only widen buffering.
      media.preload = this.options.preloadOnDemand;
    }

    const waitMs = this.options.waitTimeoutMs ?? 30_000;

    if (media.readyState < 1) {
      await waitForEvent(media, ["loadedmetadata", "error"], waitMs);
      if (stale()) return { status: "stale" };
    }
    this.switchingSource = false;

    const seconds = clampSeconds(media, request.targetMs);
    if (Math.abs(media.currentTime - seconds) > 0.04) {
      this.stats.seeks += 1;
      media.currentTime = seconds;
      const settled = await waitForEvent(media, ["seeked", "error"], waitMs);
      if (stale()) return { status: "stale" };
      if (settled === "error") {
        // Do NOT reload; the element keeps its position and can retry on Play.
        this.setPhase("error");
        return { status: "error", message: "Playback stalled — tap Play to continue." };
      }
    }

    this.setPhase("ready");
    const positionMs = Math.round(seconds * 1000);
    if (!request.autoplay) return { status: "landed", positionMs };

    try {
      this.stats.playCalls += 1;
      await media.play();
    } catch (error) {
      if (stale()) return { status: "stale" };
      const name =
        error && typeof error === "object" && "name" in error ? String(error.name) : "";
      if (name === "AbortError") return { status: "landed", positionMs };
      if (name === "NotAllowedError") {
        this.setPhase("ready");
        return { status: "landed", positionMs };
      }
      this.setPhase("error");
      return { status: "error", message: "Playback could not start — tap Play to try again." };
    }
    if (stale()) return { status: "stale" };
    this.setPhase("playing");
    return { status: "playing", positionMs };
  }

  /** Error handling entry point — recoverable noise never calls load(). */
  handleMediaError(code: number | undefined): MediaErrorVerdict {
    const verdict = classifyMediaError(code, {
      seeking: this.isSeeking(),
      switchingSource: this.switchingSource,
      hasData: this.media.readyState >= 2,
    });
    if (verdict.fatal) this.setPhase("error");
    return verdict;
  }

  markPlaying() {
    this.setPhase("playing");
  }

  markPaused() {
    if (this.phaseValue === "playing") this.setPhase("ready");
  }
}
