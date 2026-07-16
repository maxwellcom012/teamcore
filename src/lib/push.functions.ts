import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";
import {
  getPublicVapidKey,
  isVapidConfigured,
  sendWebPushNotification,
  type WebPushPayload,
} from "@/lib/webpush";

/**
 * Return the VAPID public key so browsers can subscribe. Safe to expose.
 */
export const getPushConfig = createServerFn({ method: "GET" }).handler(async () => {
  const vapidConfigured = isVapidConfigured();
  return {
    vapidPublicKey: getPublicVapidKey(),
    configured: vapidConfigured,
    vapidConfigured,
  };
});

type PushRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

async function deliverToUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  targetUserId: string,
  payload: WebPushPayload,
) {
  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .eq("user_id", targetUserId)
    .is("deleted_at", null);
  if (error) throw new Error(error.message);

  let sent = 0;
  let failed = 0;
  let removed = 0;
  const now = new Date().toISOString();

  const errors: string[] = [];
  await Promise.all(
    (subs ?? []).map(async (s: PushRow) => {
      const res = await sendWebPushNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        // iOS (Apple Push Service) reliably delivers foreground/background
        // notifications only when Urgency is "high". Normal urgency can be
        // silently dropped when the device is idle.
        { urgency: "high", ttl: 60 },
      );
      if (res.ok) {
        sent += 1;
        await supabase
          .from("push_subscriptions")
          .update({ last_seen_at: now })
          .eq("id", s.id);
      } else if (res.gone) {
        removed += 1;
        await supabase
          .from("push_subscriptions")
          .update({ deleted_at: now })
          .eq("id", s.id);
      } else {
        failed += 1;
        if (res.error) {
          errors.push(`[${res.statusCode ?? "?"}] ${res.error.slice(0, 200)}`);
        }
      }
    }),
  );

  return { total: subs?.length ?? 0, sent, failed, removed, errors };
}

/**
 * Send a test push to a target user (defaults to caller). Requires
 * notifications.manage when targeting other users.
 */
export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { targetUserId?: string; title?: string; body?: string }) => input ?? {})
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const target = data.targetUserId ?? userId;
    if (target !== userId) {
      await requirePermission(supabase, userId, "notifications.manage");
    }

    const payload: WebPushPayload = {
      title: data.title?.trim() || "Club app test notification",
      body:
        data.body?.trim() ||
        "If you can see this, push notifications are working on this device.",
      url: "/mobile-app",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "club-app-test",
    };

    return await deliverToUser(supabase, target, payload);
  });

/**
 * Send a "please sign back in" push to the caller's own devices. Called from
 * the app immediately BEFORE `supabase.auth.signOut()` so we still have an
 * authenticated context to identify the user's subscriptions.
 */
export const sendReloginPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const payload: WebPushPayload = {
      title: "You've been signed out",
      body: "Tap to sign back in to SHABANA FC.",
      url: "/auth",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "shabana-relogin",
    };
    try {
      return await deliverToUser(supabase, userId, payload);
    } catch (err) {
      // Never block sign-out on push delivery failures.
      console.warn("[sendReloginPush] failed", (err as Error).message);
      return { total: 0, sent: 0, failed: 0, removed: 0, errors: [(err as Error).message] };
    }
  });

/** Push status for the currently signed-in user (device count only). */
export const getPushStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { count, error } = await supabase
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("deleted_at", null);
    if (error) throw new Error(error.message);
    return {
      deviceCount: count ?? 0,
      configured: isVapidConfigured(),
      vapidConfigured: isVapidConfigured(),
    };
});

/**
 * Admin-only: send a test push to a specific subscription (by id), regardless
 * of which user owns it. Useful for verifying delivery to a specific device
 * (e.g. an iPhone registered under a different account) from the admin
 * dashboard.
 */
export const sendTestPushToSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { subscriptionId: string; title?: string; body?: string; url?: string }) => {
      if (!input?.subscriptionId) throw new Error("subscriptionId is required");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth, device_name")
      .eq("id", data.subscriptionId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!sub) throw new Error("Subscription not found or has been removed.");

    const payload: WebPushPayload = {
      title: data.title?.trim() || "Club app test notification",
      body:
        data.body?.trim() ||
        `If you can see this, push notifications are working on ${sub.device_name ?? "this device"}.`,
      url: data.url ?? "/mobile-app",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "club-app-test",
    };

    const res = await sendWebPushNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      payload,
      { urgency: "high", ttl: 60 },
    );

    const now = new Date().toISOString();
    if (res.ok) {
      await supabaseAdmin
        .from("push_subscriptions")
        .update({ last_seen_at: now })
        .eq("id", sub.id);
      return { ok: true, gone: false, statusCode: res.statusCode ?? 201, error: null as string | null };
    }
    if (res.gone) {
      await supabaseAdmin
        .from("push_subscriptions")
        .update({ deleted_at: now })
        .eq("id", sub.id);
      return {
        ok: false,
        gone: true,
        statusCode: res.statusCode ?? 410,
        error: "This subscription is no longer valid and has been removed.",
      };
    }
    return {
      ok: false,
      gone: false,
      statusCode: res.statusCode ?? 0,
      error: res.error ?? "Push service rejected the notification.",
    };
  });

