/**
 * Server-only Web Push helpers. Import from server functions or server routes only.
 *
 * Uses standards-based VAPID via `@block65/webcrypto-web-push` — a Web Crypto +
 * fetch implementation that runs on Cloudflare Workers (workerd). The
 * classic `web-push` npm package depends on Node's `https` module + agents
 * and does not work reliably in Workers.
 */
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";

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
  push_id?: string;
};


export type SendResult = {
  ok: boolean;
  statusCode?: number;
  /** True when the endpoint is permanently gone (410) or invalid (404). */
  gone: boolean;
  error?: string;
};

export type PushUrgency = "low" | "normal" | "high";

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
  if (trimmed.startsWith("//")) return false;
  if (/[\u0000-\u001f\s]/.test(trimmed)) return false;
  return true;
}

export async function sendWebPushNotification(
  subscription: WebPushSubscription,
  payload: WebPushPayload,
  options: SendOptions = {},
): Promise<SendResult> {
  if (!isVapidConfigured()) {
    return { ok: false, gone: false, error: "VAPID keys are not configured on the server." };
  }
  if (payload.url && !isSafeNotificationUrl(payload.url)) {
    return {
      ok: false,
      gone: false,
      error: "Rejected: notification url must be a same-origin path starting with '/'.",
    };
  }

  const ttl = Math.max(0, Math.floor(options.ttl ?? DEFAULT_TTL_SECONDS));
  const urgency: PushUrgency = options.urgency ?? "normal";

  const sub: PushSubscription = {
    endpoint: subscription.endpoint,
    expirationTime: null,
    keys: { auth: subscription.keys.auth, p256dh: subscription.keys.p256dh },
  };

  try {
    const built = await buildPushPayload(
      { data: payload, options: { ttl, urgency } },
      sub,
      {
        subject: process.env.VAPID_SUBJECT,
        publicKey: process.env.VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
      },
    );

    const res = await fetch(subscription.endpoint, {
      method: built.method,
      headers: built.headers,
      body: built.body as BodyInit,
    });

    // Apple's web push bridge returns tracing headers useful for debugging.
    const isApple = /(^|\.)push\.apple\.com$/i.test(new URL(subscription.endpoint).hostname);
    if (isApple) {
      console.log("[webpush] apple response", {
        status: res.status,
        apnsId: res.headers.get("apns-id"),
        apnsUniqueId: res.headers.get("apns-unique-id"),
        reason: res.headers.get("apns-reason"),
      });
    }

    if (res.ok || res.status === 201 || res.status === 202) {
      return { ok: true, statusCode: res.status, gone: false };
    }
    const gone = res.status === 404 || res.status === 410;
    let errBody = "";
    try {
      errBody = await res.text();
    } catch {
      /* ignore */
    }
    return {
      ok: false,
      statusCode: res.status,
      gone,
      error: errBody || `Push endpoint responded ${res.status}`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Push delivery failed";
    return { ok: false, gone: false, error: message };
  }
}

export function getPublicVapidKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}
