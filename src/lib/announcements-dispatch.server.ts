// Server-only announcement notification dispatcher.
// Import DYNAMICALLY from server function handlers / server routes only:
//   const { dispatchAnnouncementNotifications } = await import("@/lib/announcements-dispatch.server");
//
// Delivery rule: an announcement notifies its audience exactly once — when it
// is published AND its publish time has arrived. Future-dated announcements
// stay silent until the /api/public/hooks/announcement-dispatch cron picks
// them up. `notification_sent_at` is the idempotency stamp.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { AnnouncementDeliveryInfo } from "@/lib/announcements.functions";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendWebPushNotification, isVapidConfigured } from "@/lib/webpush";

type Audience = Database["public"]["Enums"]["announcement_audience"];

export type AnnouncementDelivery = {
  /** users matching the audience */
  targeted: number;
  /** users with at least one active push subscription */
  pushReachable: number;
  /** push messages accepted by the push service */
  pushSent: number;
};

export type DispatchResult =
  | { sent: true; delivery: AnnouncementDelivery }
  | { sent: false; reason: "not-found" | "archived" | "draft" | "future" | "already-sent" };

export async function resolveAnnouncementAudienceUserIds(
  client: SupabaseClient<Database>,
  audience: Audience,
  roles: string[],
): Promise<string[]> {
  if (audience === "players") {
    const { data } = await client
      .from("players")
      .select("profile_id")
      .is("deleted_at", null)
      .not("profile_id", "is", null);
    return (data ?? [])
      .map((r) => r.profile_id)
      .filter((v): v is string => !!v);
  }
  if (audience === "staff") {
    const { data: playerIds } = await client
      .from("players")
      .select("profile_id")
      .not("profile_id", "is", null);
    const excluded = new Set(
      (playerIds ?? [])
        .map((r) => r.profile_id)
        .filter((v): v is string => !!v),
    );
    const { data: profs } = await client.from("profiles").select("id");
    return (profs ?? []).map((r) => r.id).filter((id) => !excluded.has(id));
  }
  if (audience === "role" && roles.length > 0) {
    const { data: roleRows } = await client.from("roles").select("id,key").in("key", roles);
    const roleIds = (roleRows ?? []).map((r) => r.id);
    if (roleIds.length === 0) return [];
    const { data: urRows } = await client
      .from("user_roles")
      .select("user_id")
      .in("role_id", roleIds);
    return Array.from(new Set((urRows ?? []).map((r) => r.user_id).filter(Boolean)));
  }
  // audience === "all" (or fallback)
  const { data: profs } = await client.from("profiles").select("id");
  return (profs ?? []).map((r) => r.id);
}

/**
 * Dispatch now when the publish time has arrived; otherwise the
 * announcement-dispatch cron sends it when `published_at` comes due.
 * Never throws — failures are logged and reported as { kind: "none" }.
 */
export async function dispatchAnnouncementIfDue(
  id: string,
  publishedAt: string,
): Promise<AnnouncementDeliveryInfo> {
  if (new Date(publishedAt).getTime() > Date.now()) {
    return { kind: "scheduled", at: publishedAt };
  }
  try {
    const result = await dispatchAnnouncementNotifications(id);
    if (result.sent) return { kind: "sent", ...result.delivery };
    return { kind: "none" };
  } catch (err) {
    console.warn("[announcements] dispatch failed", (err as Error).message);
    return { kind: "none" };
  }
}

/**
 * Dispatch an announcement's notifications (in-app + push) if it is due.
 * Safe to call repeatedly — the `notification_sent_at` stamp makes it idempotent.
 */
export async function dispatchAnnouncementNotifications(
  announcementId: string,
): Promise<DispatchResult> {
  const { data: row, error } = await supabaseAdmin
    .from("announcements")
    .select(
      "id,title,body,audience,audience_roles,published_at,deleted_at,notification_sent_at",
    )
    .eq("id", announcementId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return { sent: false, reason: "not-found" };
  if (row.deleted_at) return { sent: false, reason: "archived" };
  if (!row.published_at) return { sent: false, reason: "draft" };
  if (row.notification_sent_at) return { sent: false, reason: "already-sent" };
  if (new Date(row.published_at).getTime() > Date.now()) {
    return { sent: false, reason: "future" };
  }

  const targets = await resolveAnnouncementAudienceUserIds(
    supabaseAdmin,
    row.audience,
    row.audience_roles ?? [],
  );

  const nowIso = new Date().toISOString();
  const preview = row.body.replace(/\s+/g, " ").trim().slice(0, 140);

  // 1) In-app notifications for every target — visible in the notifications
  //    center even when the user never enabled push.
  if (targets.length > 0) {
    const { error: nErr } = await supabaseAdmin.from("notifications").insert(
      targets.map((uid) => ({
        recipient_user_id: uid,
        type: "club_announcement" as const,
        channel: "inapp" as const,
        module_key: null,
        title: row.title,
        message: preview || "New announcement",
        variables: {},
        metadata: {},
        related_type: "announcement",
        related_id: row.id,
        status: "sent" as const,
        sent_at: nowIso,
      })),
    );
    if (nErr) console.warn("[announcements] in-app insert failed", nErr.message);
  }

  // 2) Web push to subscribed devices.
  let pushReachable = 0;
  let pushSent = 0;
  if (targets.length > 0 && isVapidConfigured()) {
    const { data: subs, error: sErr } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth,user_id")
      .in("user_id", targets)
      .is("deleted_at", null);
    if (sErr) {
      console.warn("[announcements] fetch subs failed", sErr.message);
    } else {
      const subList = subs ?? [];
      pushReachable = new Set(subList.map((s) => s.user_id)).size;
      const payload = {
        title: row.title,
        body: preview || "New announcement",
        url: `/announcements/${row.id}`,
        tag: `announcement-${row.id}`,
      };
      await Promise.all(
        subList.map(async (s) => {
          try {
            const res = await sendWebPushNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload,
              { urgency: "high", ttl: 3600 },
            );
            if (res.ok) {
              pushSent += 1;
              await supabaseAdmin
                .from("push_subscriptions")
                .update({ last_seen_at: nowIso })
                .eq("id", s.id);
            } else if (res.gone) {
              await supabaseAdmin
                .from("push_subscriptions")
                .update({ deleted_at: nowIso })
                .eq("id", s.id);
            } else {
              console.warn("[announcements] delivery failed", res.statusCode, res.error);
            }
          } catch (err) {
            console.warn("[announcements] send exception", (err as Error).message);
          }
        }),
      );
    }
  }

  // 3) Stamp AFTER work completes — the serverless worker cancels pending
  //    work on response, so every await above must settle first.
  const { error: uErr } = await supabaseAdmin
    .from("announcements")
    .update({ notification_sent_at: nowIso })
    .eq("id", row.id)
    .is("notification_sent_at", null);
  if (uErr) console.warn("[announcements] stamp failed", uErr.message);

  return {
    sent: true,
    delivery: { targeted: targets.length, pushReachable, pushSent },
  };
}
