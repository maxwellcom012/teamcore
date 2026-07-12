import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

/**
 * Web Push subscription management.
 *
 * Stores per-device Web Push subscriptions so a future dispatcher can deliver
 * notifications to browsers/PWAs. This module only handles storage; no push
 * delivery, VAPID, or FCM logic lives here.
 */

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_type: string | null;
  device_name: string | null;
  user_agent: string | null;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type PushSubscriptionAdminRow = PushSubscriptionRow & {
  user_email: string | null;
  user_name: string | null;
};

export type PushSubscriptionStats = {
  total_subscriptions: number;
  active_subscriptions: number;
  users_with_subscriptions: number;
  devices_by_type: Record<string, number>;
};

export type RegisterPushInput = {
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceType?: string | null;
  deviceName?: string | null;
  userAgent?: string | null;
};

/** List the caller's active (non-deleted) push subscriptions. */
export const listMyPushSubscriptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const selectColumns =
      "id, user_id, endpoint, p256dh, auth, device_type, device_name, user_agent, last_seen_at, created_at, updated_at, deleted_at";
    const { data, error } = await supabase
      .from("push_subscriptions")
      .select(selectColumns)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("last_seen_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as PushSubscriptionRow[];
  });

/** List active subscriptions for notification/mobile-app administrators. */
export const listPushSubscriptionsForAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["notifications.manage", "settings.manage"]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const selectColumns =
      "id, user_id, endpoint, p256dh, auth, device_type, device_name, user_agent, last_seen_at, created_at, updated_at, deleted_at";

    const { data, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select(`${selectColumns}, profiles:user_id(email, full_name, display_name)`)
      .is("deleted_at", null)
      .order("last_seen_at", { ascending: false });
    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => {
      const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const userName = profile?.display_name || profile?.full_name || null;
      const { profiles: _profiles, ...subscription } = row;
      return {
        ...subscription,
        user_email: profile?.email ?? null,
        user_name: userName,
      };
    }) as PushSubscriptionAdminRow[];
  });

/**
 * Register (or refresh) a Web Push subscription for the current user.
 * Upserts by endpoint: re-registering the same endpoint updates the keys,
 * device metadata, last_seen_at, and clears any prior soft delete.
 */
export const registerPushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: RegisterPushInput) => {
    if (!input?.endpoint || typeof input.endpoint !== "string") {
      throw new Error("endpoint is required");
    }
    if (!input.p256dh || typeof input.p256dh !== "string") {
      throw new Error("p256dh is required");
    }
    if (!input.auth || typeof input.auth !== "string") {
      throw new Error("auth is required");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const now = new Date().toISOString();
    const selectColumns =
      "id, user_id, endpoint, p256dh, auth, device_type, device_name, user_agent, last_seen_at, created_at, updated_at, deleted_at";

    // Look up existing row by endpoint (unique).
    const { data: existing, error: findErr } = await supabase
      .from("push_subscriptions")
      .select("id, user_id")
      .eq("endpoint", data.endpoint)
      .maybeSingle();
    if (findErr) throw new Error(findErr.message);

    if (existing) {
      // Belongs to another user? RLS will block the update; guard early.
      if (existing.user_id !== userId) {
        throw new Error("This subscription endpoint belongs to another account.");
      }
      const { data: updated, error: updErr } = await supabase
        .from("push_subscriptions")
        .update({
          p256dh: data.p256dh,
          auth: data.auth,
          device_type: data.deviceType ?? null,
          device_name: data.deviceName ?? null,
          user_agent: data.userAgent ?? null,
          last_seen_at: now,
          deleted_at: null,
        })
        .eq("id", existing.id)
        .select(selectColumns)
        .single();
      if (updErr) throw new Error(updErr.message);
      return updated as PushSubscriptionRow;
    }

    const { data: inserted, error: insErr } = await supabase
      .from("push_subscriptions")
      .insert({
        user_id: userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        device_type: data.deviceType ?? null,
        device_name: data.deviceName ?? null,
        user_agent: data.userAgent ?? null,
        last_seen_at: now,
      })
      .select(selectColumns)
      .single();
    if (insErr) throw new Error(insErr.message);
    return inserted as PushSubscriptionRow;
  });

/** Touch the last_seen_at timestamp of one of the caller's subscriptions. */
export const updatePushSubscriptionLastSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { subscriptionId: string }) => {
    if (!input?.subscriptionId) throw new Error("subscriptionId is required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("push_subscriptions")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", data.subscriptionId)
      .eq("user_id", userId)
      .is("deleted_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Soft-delete one of the caller's subscriptions. */
export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { subscriptionId: string }) => {
    if (!input?.subscriptionId) throw new Error("subscriptionId is required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: ownRows, error: ownErr } = await supabase
      .from("push_subscriptions")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.subscriptionId)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .select("id");
    if (ownErr) throw new Error(ownErr.message);
    if ((ownRows ?? []).length > 0) {
      return { ok: true };
    }

    await requireAnyPermission(supabase, userId, ["notifications.manage", "settings.manage"]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.subscriptionId)
      .is("deleted_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Aggregate stats across all subscriptions. Requires notifications.manage. */
export const getPushSubscriptionStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");

    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("user_id, device_type, deleted_at");
    if (error) throw new Error(error.message);

    const rows = data ?? [];
    const active = rows.filter((r) => r.deleted_at === null);
    const usersWith = new Set(active.map((r) => r.user_id));
    const byType: Record<string, number> = {};
    for (const r of active) {
      const key = (r.device_type ?? "unknown").toLowerCase();
      byType[key] = (byType[key] ?? 0) + 1;
    }

    const stats: PushSubscriptionStats = {
      total_subscriptions: rows.length,
      active_subscriptions: active.length,
      users_with_subscriptions: usersWith.size,
      devices_by_type: byType,
    };
    return stats;
  });
