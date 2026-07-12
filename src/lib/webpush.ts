/**
 * Server-only Web Push helpers. Import from server functions or server routes only.
 *
 * Uses standards-based VAPID via the `web-push` npm package. No FCM, no paid services.
 */
import webpush from "web-push";

let configured = false;

function configure() {
  if (configured) return;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subj = process.env.VAPID_SUBJECT ?? "mailto:notifications@example.com";
  if (!pub || !priv) {
    throw new Error("VAPID keys are not configured on the server.");
  }
  webpush.setVapidDetails(subj, pub, priv);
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

export async function sendWebPushNotification(
  subscription: WebPushSubscription,
  payload: WebPushPayload,
): Promise<SendResult> {
  configure();
  try {
    const res = await webpush.sendNotification(
      subscription,
      generateWebPushPayload(payload),
      { TTL: 60 },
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
