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
      title: data.title?.trim() || "TeamCore test notification",
      body:
        data.body?.trim() ||
        "If you can see this, push notifications are working on this device.",
      url: "/mobile-app",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "teamcore-test",
    };

    return await deliverToUser(supabase, target, payload);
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
