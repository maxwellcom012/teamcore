/**
 * Server-only Web Push helpers. Import from server functions or server routes only.
 *
 * Uses standards-based VAPID via the `web-push` npm package. No FCM, no paid services.
 */
import webpush from "web-push";

let configured = false;

const PLACEHOLDER_SUBJECT = "mailto:notifications@example.com";

export function isVapidSubjectValid(subj: string | undefined | null): boolean {
  if (!subj) return false;
  if (subj.trim() === PLACEHOLDER_SUBJECT) return false;
  if (subj.startsWith("mailto:")) {
    const email = subj.slice("mailto:".length).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
    if (/example\.(com|org|net)$/i.test(email)) return false;
    return true;
  }
  if (subj.startsWith("https://")) {
    try {
      const u = new URL(subj);
      return !/example\.(com|org|net)$/i.test(u.hostname);
    } catch {
      return false;
    }
  }
  return false;
}

export function isVapidConfigured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      isVapidSubjectValid(process.env.VAPID_SUBJECT),
  );
}

function configure() {
  if (configured) return;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subj = process.env.VAPID_SUBJECT;
  if (!pub || !priv) {
    throw new Error("VAPID keys are not configured on the server.");
  }
  if (!isVapidSubjectValid(subj)) {
    throw new Error(
      "VAPID_SUBJECT is missing or uses a placeholder. Set a real mailto: or https:// contact URL.",
    );
  }
  webpush.setVapidDetails(subj as string, pub, priv);
  configured = true;
}

export type WebPushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type WebPushPayload = {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  badge?: string;
  tag?: string;
};

export function generateWebPushPayload(payload: WebPushPayload): string {
  return JSON.stringify(payload);
}

export type SendResult = {
  ok: boolean;
  statusCode?: number;
  /** True when the endpoint is permanently gone (410) or invalid (404). */
  gone: boolean;
  error?: string;
};

export type PushUrgency = "very-low" | "low" | "normal" | "high";

export type SendOptions = {
  /** Time-to-live in seconds. Defaults to 1 hour. */
  ttl?: number;
  /** Push urgency hint. Defaults to "normal". */
  urgency?: PushUrgency;
};

const DEFAULT_TTL_SECONDS = 3600;

/**
 * Validate that a notification URL is a same-origin path. Prevents open-redirect
 * and dangerous scheme injection via notification data.
 */
export function isSafeNotificationUrl(url: string | undefined): boolean {
  if (!url) return true;
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/")) return false;
  // Reject protocol-relative URLs like "//evil.com/path"
  if (trimmed.startsWith("//")) return false;
  // Reject any control characters or embedded schemes
  if (/[\u0000-\u001f\s]/.test(trimmed)) return false;
  return true;
}

export async function sendWebPushNotification(
  subscription: WebPushSubscription,
  payload: WebPushPayload,
  options: SendOptions = {},
): Promise<SendResult> {
  configure();
  if (payload.url && !isSafeNotificationUrl(payload.url)) {
    return {
      ok: false,
      gone: false,
      error: "Rejected: notification url must be a same-origin path starting with '/'.",
    };
  }
  const ttl = Math.max(0, Math.floor(options.ttl ?? DEFAULT_TTL_SECONDS));
  const urgency: PushUrgency = options.urgency ?? "normal";
  try {
    const res = await webpush.sendNotification(
      subscription,
      generateWebPushPayload(payload),
      { TTL: ttl, urgency },
    );
    return { ok: true, statusCode: res.statusCode, gone: false };
  } catch (err: unknown) {
    const e = err as { statusCode?: number; body?: string; message?: string };
    const status = typeof e?.statusCode === "number" ? e.statusCode : 0;
    const gone = status === 404 || status === 410;
    return {
      ok: false,
      statusCode: status || undefined,
      gone,
      error: e?.body || e?.message || "Push delivery failed",
    };
  }
}

export function getPublicVapidKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}
