import { supabase } from "@/integrations/supabase/client";

/**
 * Single activity tracking service. Records product usage only — never
 * keystrokes, form contents, passwords or query strings. Writes are queued
 * and batched so navigation is never blocked.
 */

export type ActivityEventType =
  | "login"
  | "logout"
  | "session_start"
  | "session_end"
  | "page_view"
  | "page_exit"
  | "match_opened"
  | "player_profile_opened"
  | "visualization_opened"
  | "sequence_opened"
  | "analysis_opened"
  | "tagging_opened"
  | "video_opened"
  | "video_played"
  | "clip_opened"
  | "report_downloaded"
  | "search_performed"
  | "filter_used";

export interface TrackInput {
  eventType: ActivityEventType;
  route?: string | null;
  pageName?: string | null;
  feature?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  matchId?: string | null;
  playerId?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, string | number | boolean | null>;
  occurredAt?: string;
}

const SESSION_KEY = "teamcore_activity_session";
/** No real interaction for this long ends the session. */
export const SESSION_IDLE_TIMEOUT_MS = 30 * 60_000;
/** A visible tab only counts as "active" for this long after the last input. */
export const ACTIVE_INPUT_WINDOW_MS = 60_000;
const HEARTBEAT_MS = 30_000;
const FLUSH_MS = 10_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StoredSession {
  id: string;
  userId: string;
  lastActive: number;
}

interface Device {
  device_type: string;
  browser: string;
  operating_system: string;
}

export function parseUserAgent(ua: string): Device {
  const l = ua.toLowerCase();
  const device_type = /ipad|tablet/.test(l)
    ? "tablet"
    : /mobi|iphone|android/.test(l)
      ? "mobile"
      : "desktop";
  const browser = /edg\//.test(l)
    ? "Edge"
    : /opr\/|opera/.test(l)
      ? "Opera"
      : /firefox|fxios/.test(l)
        ? "Firefox"
        : /chrome|crios/.test(l)
          ? "Chrome"
          : /safari/.test(l)
            ? "Safari"
            : "Other";
  const operating_system = /windows/.test(l)
    ? "Windows"
    : /iphone|ipad|ios/.test(l)
      ? "iOS"
      : /android/.test(l)
        ? "Android"
        : /mac os/.test(l)
          ? "macOS"
          : /linux/.test(l)
            ? "Linux"
            : "Other";
  return { device_type, browser, operating_system };
}

/** Strips query strings / hashes so tokens never reach the log. */
export function safeRoute(path: string): string {
  return path.split(/[?#]/)[0]!.slice(0, 200);
}

const asUuid = (v: string | null | undefined) => (v && UUID_RE.test(v) ? v : null);

type Row = Record<string, unknown>;

class ActivityTracker {
  private userId: string | null = null;
  private role: string | null = null;
  private device: Device | null = null;
  private queue: Row[] = [];
  private lastInput = Date.now();
  private lastBeat = Date.now();
  private timers: number[] = [];
  private started = false;
  private page: { route: string; enteredAt: number; activeMs: number; base: TrackInput } | null =
    null;

  start(userId: string, role: string | null) {
    if (typeof window === "undefined") return;
    this.role = role;
    if (this.userId === userId && this.started) return;
    this.userId = userId;
    this.device = parseUserAgent(navigator.userAgent);
    this.ensureSession();
    if (this.started) return;
    this.started = true;
    const onInput = () => {
      this.lastInput = Date.now();
    };
    for (const e of ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"]) {
      window.addEventListener(e, onInput, { passive: true, capture: true });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        this.beat();
        this.closePage();
        void this.flush();
      } else {
        this.lastInput = Date.now();
        this.lastBeat = Date.now();
        this.ensureSession();
        if (this.page) this.page.enteredAt = Date.now();
      }
    });
    window.addEventListener("pagehide", () => {
      this.closePage();
      void this.flush();
    });
    this.timers.push(window.setInterval(() => this.beat(), HEARTBEAT_MS));
    this.timers.push(window.setInterval(() => void this.flush(), FLUSH_MS));
  }

  stop() {
    this.timers.forEach((t) => window.clearInterval(t));
    this.timers = [];
    this.started = false;
    this.userId = null;
    this.page = null;
  }

  /** True when the tab is visible, focused-ish and touched recently. */
  private isActiveNow(now: number) {
    return (
      document.visibilityState === "visible" && now - this.lastInput < ACTIVE_INPUT_WINDOW_MS
    );
  }

  private readSession(): StoredSession | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as StoredSession) : null;
    } catch {
      return null;
    }
  }

  private writeSession(s: StoredSession) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch {
      /* storage full / private mode */
    }
  }

  /** Shared across tabs; rotates after the idle timeout. */
  ensureSession(): string | null {
    if (!this.userId) return null;
    const now = Date.now();
    const cur = this.readSession();
    if (cur && cur.userId === this.userId && now - cur.lastActive < SESSION_IDLE_TIMEOUT_MS) {
      return cur.id;
    }
    if (cur && cur.userId === this.userId) {
      void this.rpcTouch(cur.id, 0, true, "timeout");
    }
    const id = crypto.randomUUID();
    this.writeSession({ id, userId: this.userId, lastActive: now });
    void this.rpcTouch(id, 0, false).then(() => {
      this.enqueue({ eventType: "session_start" });
    });
    return id;
  }

  private async rpcTouch(id: string, delta: number, end: boolean, reason?: string) {
    try {
      await supabase.rpc("activity_touch_session", {
        _session_id: id,
        _active_delta: delta,
        _end: end,
        _end_reason: reason ?? undefined,
        _role: this.role ?? undefined,
        _device: this.device?.device_type,
        _browser: this.device?.browser,
        _os: this.device?.operating_system,
      });
    } catch {
      /* offline: active time for this beat is lost, nothing else */
    }
  }

  private beat() {
    if (!this.userId) return;
    const now = Date.now();
    const elapsed = Math.min(now - this.lastBeat, HEARTBEAT_MS * 2);
    this.lastBeat = now;
    if (!this.isActiveNow(now)) return;
    const id = this.ensureSession();
    if (!id) return;
    const cur = this.readSession();
    if (cur) this.writeSession({ ...cur, lastActive: now });
    if (this.page) this.page.activeMs += elapsed;
    void this.rpcTouch(id, Math.round(elapsed / 1000), false);
  }

  enqueue(input: TrackInput) {
    if (!this.userId || typeof window === "undefined") return;
    const session = this.readSession();
    this.queue.push({
      user_id: this.userId,
      session_id: session?.userId === this.userId ? session.id : null,
      user_role: this.role,
      event_type: input.eventType,
      occurred_at: input.occurredAt ?? new Date().toISOString(),
      route: input.route ? safeRoute(input.route) : null,
      page_name: input.pageName ?? null,
      feature: input.feature ?? null,
      entity_type: input.entityType ?? null,
      entity_id: asUuid(input.entityId),
      match_id: asUuid(input.matchId),
      player_id: asUuid(input.playerId),
      duration_ms: input.durationMs ?? null,
      metadata: input.metadata ?? {},
      ...this.device,
    });
    if (this.queue.length >= 20) void this.flush();
  }

  /** Records a page entry; ignores repeats of the same path (re-renders). */
  trackPage(route: string, base: TrackInput, domain: TrackInput[]) {
    const path = safeRoute(route);
    if (this.page?.route === path) return;
    this.closePage();
    this.page = { route: path, enteredAt: Date.now(), activeMs: 0, base };
    this.enqueue({ ...base, eventType: "page_view", route: path });
    for (const d of domain) this.enqueue({ ...base, ...d, route: path });
  }

  private closePage() {
    if (!this.page) return;
    const p = this.page;
    this.page = null;
    // Active time only — an idle open tab adds nothing.
    const durationMs = Math.round(p.activeMs);
    this.enqueue({ ...p.base, eventType: "page_exit", route: p.route, durationMs });
  }

  async flush() {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0, 100);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await supabase.from("activity_events").insert(batch as any);
    if (error) {
      // Keep for the next attempt (offline), but never grow without bound.
      this.queue = [...batch, ...this.queue].slice(-500);
    }
  }

  async logout() {
    this.closePage();
    this.enqueue({ eventType: "logout" });
    this.enqueue({ eventType: "session_end", metadata: { reason: "logout" } });
    await this.flush();
    const cur = this.readSession();
    if (cur) await this.rpcTouch(cur.id, 0, true, "logout");
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    this.stop();
  }
}

export const activityTracker = new ActivityTracker();

/** Explicit domain action (video played, report downloaded, …). */
export function trackActivity(input: TrackInput) {
  activityTracker.enqueue(input);
}
