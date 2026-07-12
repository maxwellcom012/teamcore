// Server-only helpers to fan out web-push notifications on domain events.
// Import DYNAMICALLY from server function handlers only:
//   const { notifyUserIds } = await import("@/lib/push-triggers.server");
//
// All functions are best-effort: they never throw, and log failures instead.

import { sendWebPushNotification, isVapidConfigured, type WebPushPayload } from "@/lib/webpush";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type SubRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

async function sendToSubs(subs: SubRow[], payload: WebPushPayload) {
  const now = new Date().toISOString();
  await Promise.all(
    subs.map(async (s) => {
      try {
        const res = await sendWebPushNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { urgency: "high", ttl: 60 },
        );
        if (res.ok) {
          await supabaseAdmin
            .from("push_subscriptions")
            .update({ last_seen_at: now })
            .eq("id", s.id);
        } else if (res.gone) {
          await supabaseAdmin
            .from("push_subscriptions")
            .update({ deleted_at: now })
            .eq("id", s.id);
        } else {
          console.warn("[push-triggers] delivery failed", res.statusCode, res.error);
        }
      } catch (err) {
        console.warn("[push-triggers] send exception", (err as Error).message);
      }
    }),
  );
}

/** Deliver a push to a set of user (profile) IDs. */
export async function notifyUserIds(userIds: string[], payload: WebPushPayload): Promise<void> {
  try {
    if (!isVapidConfigured() || userIds.length === 0) return;
    const uniq = Array.from(new Set(userIds.filter(Boolean)));
    if (uniq.length === 0) return;
    const { data: subs, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .in("user_id", uniq)
      .is("deleted_at", null);
    if (error) {
      console.warn("[push-triggers] fetch subs failed", error.message);
      return;
    }
    await sendToSubs((subs ?? []) as SubRow[], payload);
  } catch (err) {
    console.warn("[push-triggers] notifyUserIds error", (err as Error).message);
  }
}

/** Look up the profile_id (auth user id) for the given player IDs. */
export async function playerIdsToUserIds(playerIds: string[]): Promise<string[]> {
  if (playerIds.length === 0) return [];
  const { data, error } = await supabaseAdmin
    .from("players")
    .select("profile_id")
    .in("id", playerIds);
  if (error) {
    console.warn("[push-triggers] players lookup failed", error.message);
    return [];
  }
  return ((data ?? []) as Array<{ profile_id: string | null }>)
    .map((r) => r.profile_id)
    .filter((v): v is string => !!v);
}

/** Notify a player by their players.id (single). */
export async function notifyPlayer(playerId: string, payload: WebPushPayload): Promise<void> {
  const ids = await playerIdsToUserIds([playerId]);
  await notifyUserIds(ids, payload);
}

/** Return user IDs of all users that hold the given permission key. */
export async function usersWithPermission(permissionKey: string): Promise<string[]> {
  try {
    const { data: perm, error: pErr } = await supabaseAdmin
      .from("permissions")
      .select("id")
      .eq("key", permissionKey)
      .maybeSingle();
    if (pErr || !perm) return [];
    const permId = (perm as { id: string }).id;

    const { data: rp, error: rpErr } = await supabaseAdmin
      .from("role_permissions")
      .select("role_id")
      .eq("permission_id", permId);
    if (rpErr || !rp || rp.length === 0) return [];
    const roleIds = (rp as Array<{ role_id: string }>).map((r) => r.role_id);

    const { data: ur, error: urErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .in("role_id", roleIds);
    if (urErr || !ur) return [];
    return Array.from(
      new Set((ur as Array<{ user_id: string }>).map((r) => r.user_id).filter(Boolean)),
    );
  } catch (err) {
    console.warn("[push-triggers] usersWithPermission error", (err as Error).message);
    return [];
  }
}

/** Notify all users holding the given permission. */
export async function notifyPermission(
  permissionKey: string,
  payload: WebPushPayload,
): Promise<void> {
  const ids = await usersWithPermission(permissionKey);
  await notifyUserIds(ids, payload);
}
