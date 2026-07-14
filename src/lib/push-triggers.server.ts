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

/**
 * Build a `user_id -> first_name` map for the given user (profile) IDs.
 * Falls back to profile display_name / full_name / email prefix / "there".
 */
export async function firstNameByUserId(userIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (userIds.length === 0) return map;
  const uniq = Array.from(new Set(userIds));
  const { data: players } = await supabaseAdmin
    .from("players")
    .select("profile_id,first_name,full_name")
    .in("profile_id", uniq);
  for (const p of players ?? []) {
    const pid = (p as { profile_id: string | null }).profile_id;
    if (!pid) continue;
    const first = ((p as { first_name: string | null }).first_name || "").trim();
    if (first) {
      map.set(pid, first);
      continue;
    }
    const full = ((p as { full_name: string | null }).full_name || "").trim();
    if (full) map.set(pid, full.split(/\s+/)[0]);
  }
  const remaining = uniq.filter((u) => !map.has(u));
  if (remaining.length > 0) {
    const { data: profs } = await supabaseAdmin
      .from("profiles")
      .select("id,display_name,full_name,email")
      .in("id", remaining);
    for (const p of profs ?? []) {
      const row = p as {
        id: string;
        display_name: string | null;
        full_name: string | null;
        email: string | null;
      };
      const source =
        (row.display_name || "").trim() ||
        (row.full_name || "").trim() ||
        (row.email || "").split("@")[0] ||
        "there";
      map.set(row.id, source.split(/\s+/)[0]);
    }
  }
  for (const u of uniq) if (!map.has(u)) map.set(u, "there");
  return map;
}

/** Send a personalized push per user, resolving first names in one batch. */
export async function notifyUserIdsPersonalized(
  userIds: string[],
  build: (firstName: string) => WebPushPayload,
): Promise<void> {
  try {
    if (!isVapidConfigured() || userIds.length === 0) return;
    const uniq = Array.from(new Set(userIds.filter(Boolean)));
    if (uniq.length === 0) return;
    const names = await firstNameByUserId(uniq);
    const { data: subs, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth,user_id")
      .in("user_id", uniq)
      .is("deleted_at", null);
    if (error) {
      console.warn("[push-triggers] personalized fetch subs failed", error.message);
      return;
    }
    const now = new Date().toISOString();
    await Promise.all(
      (subs ?? []).map(async (s) => {
        const row = s as SubRow & { user_id: string };
        const first = names.get(row.user_id) ?? "there";
        const payload = build(first);
        try {
          const res = await sendWebPushNotification(
            { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
            payload,
            { urgency: "high", ttl: 60 },
          );
          if (res.ok) {
            await supabaseAdmin
              .from("push_subscriptions")
              .update({ last_seen_at: now })
              .eq("id", row.id);
          } else if (res.gone) {
            await supabaseAdmin
              .from("push_subscriptions")
              .update({ deleted_at: now })
              .eq("id", row.id);
          }
        } catch (err) {
          console.warn("[push-triggers] personalized send exception", (err as Error).message);
        }
      }),
    );
  } catch (err) {
    console.warn("[push-triggers] notifyUserIdsPersonalized error", (err as Error).message);
  }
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
