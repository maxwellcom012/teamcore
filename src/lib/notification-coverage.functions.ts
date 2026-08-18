import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";

/**
 * Notification coverage board.
 *
 * Answers the operational question "who can actually receive our
 * notifications?" for every player on the roster, and separates the reasons a
 * player is unreachable:
 *  - enabled      : at least one live push subscription
 *  - silent       : subscription exists but the device has not been reachable
 *                   or seen for a long time (likely uninstalled the app)
 *  - revoked      : had push before, all subscriptions are now gone/removed
 *                   (turned notifications off or deleted the installed app)
 *  - never        : has an account but never allowed notifications
 *  - no_account   : player has no linked login yet
 */

export type CoverageState = "enabled" | "silent" | "revoked" | "never" | "no_account";

export type CoverageRow = {
  playerId: string;
  playerName: string;
  jerseyNumber: number | null;
  profileId: string | null;
  email: string | null;
  state: CoverageState;
  activeDevices: number;
  deviceTypes: string[];
  deviceNames: string[];
  lastDeviceSeenAt: string | null;
  firstRegisteredAt: string | null;
  revokedAt: string | null;
  lastActivityAt: string | null;
  daysSinceDeviceSeen: number | null;
  daysSinceActivity: number | null;
};

export type CoverageBoard = {
  generatedAt: string;
  rows: CoverageRow[];
  summary: {
    total: number;
    enabled: number;
    silent: number;
    revoked: number;
    never: number;
    noAccount: number;
    reachable: number;
    unreachable: number;
  };
};

/** A device that has not been reachable for this long is treated as silent. */
const SILENT_DAYS = 14;

function daysSince(iso: string | null, now: number): number | null {
  if (!iso) return null;
  return Math.floor((now - new Date(iso).getTime()) / 86_400_000);
}

export const getNotificationCoverage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CoverageBoard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "notifications.manage",
      "notifications.view",
      "settings.manage",
      "players.manage",
    ]);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = Date.now();
    const since = new Date(now - 60 * 86_400_000).toISOString();

    const [playersRes, subsRes, profilesRes, signalsRes] = await Promise.all([
      supabaseAdmin
        .from("players")
        .select("id, full_name, jersey_number, profile_id")
        .is("deleted_at", null),
      supabaseAdmin
        .from("push_subscriptions")
        .select("user_id, device_type, device_name, last_seen_at, created_at, deleted_at"),
      supabaseAdmin.from("profiles").select("id, email"),
      supabaseAdmin
        .from("presence_signals")
        .select("profile_id, player_id, occurred_at")
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .limit(8000),
    ]);

    if (playersRes.error) throw new Error(playersRes.error.message);
    if (subsRes.error) throw new Error(subsRes.error.message);

    type Sub = {
      user_id: string;
      device_type: string | null;
      device_name: string | null;
      last_seen_at: string | null;
      created_at: string | null;
      deleted_at: string | null;
    };

    const subsByUser = new Map<string, Sub[]>();
    for (const s of (subsRes.data ?? []) as Sub[]) {
      const arr = subsByUser.get(s.user_id) ?? [];
      arr.push(s);
      subsByUser.set(s.user_id, arr);
    }

    const emailByProfile = new Map<string, string | null>();
    for (const p of (profilesRes.data ?? []) as Array<{ id: string; email: string | null }>) {
      emailByProfile.set(p.id, p.email);
    }

    const activityByProfile = new Map<string, string>();
    const activityByPlayer = new Map<string, string>();
    for (const s of (signalsRes.data ?? []) as Array<{
      profile_id: string | null;
      player_id: string | null;
      occurred_at: string;
    }>) {
      if (s.profile_id && !activityByProfile.has(s.profile_id)) {
        activityByProfile.set(s.profile_id, s.occurred_at);
      }
      if (s.player_id && !activityByPlayer.has(s.player_id)) {
        activityByPlayer.set(s.player_id, s.occurred_at);
      }
    }

    const roster = (playersRes.data ?? []) as Array<{
      id: string;
      full_name: string;
      jersey_number: number | null;
      profile_id: string | null;
    }>;

    const rows: CoverageRow[] = roster.map((p) => {
      const subs = p.profile_id ? (subsByUser.get(p.profile_id) ?? []) : [];
      const active = subs.filter((s) => s.deleted_at === null);
      const removed = subs.filter((s) => s.deleted_at !== null);

      const lastDeviceSeenAt =
        active
          .map((s) => s.last_seen_at)
          .filter((v): v is string => !!v)
          .sort()
          .pop() ?? null;
      const firstRegisteredAt =
        subs
          .map((s) => s.created_at)
          .filter((v): v is string => !!v)
          .sort()[0] ?? null;
      const revokedAt =
        removed
          .map((s) => s.deleted_at)
          .filter((v): v is string => !!v)
          .sort()
          .pop() ?? null;

      const lastActivityAt =
        (p.profile_id ? activityByProfile.get(p.profile_id) : undefined) ??
        activityByPlayer.get(p.id) ??
        null;

      const daysSinceDeviceSeen = daysSince(lastDeviceSeenAt, now);
      const daysSinceActivity = daysSince(lastActivityAt, now);

      let state: CoverageState;
      if (!p.profile_id) state = "no_account";
      else if (active.length > 0) {
        state =
          daysSinceDeviceSeen !== null && daysSinceDeviceSeen >= SILENT_DAYS ? "silent" : "enabled";
      } else if (subs.length > 0) state = "revoked";
      else state = "never";

      return {
        playerId: p.id,
        playerName: p.full_name,
        jerseyNumber: p.jersey_number,
        profileId: p.profile_id,
        email: p.profile_id ? (emailByProfile.get(p.profile_id) ?? null) : null,
        state,
        activeDevices: active.length,
        deviceTypes: Array.from(
          new Set(active.map((s) => (s.device_type ?? "unknown").toLowerCase())),
        ),
        deviceNames: active.map((s) => s.device_name ?? "Unnamed device"),
        lastDeviceSeenAt,
        firstRegisteredAt,
        revokedAt,
        lastActivityAt,
        daysSinceDeviceSeen,
        daysSinceActivity,
      };
    });

    const order: Record<CoverageState, number> = {
      revoked: 0,
      silent: 1,
      never: 2,
      no_account: 3,
      enabled: 4,
    };
    rows.sort(
      (a, b) => order[a.state] - order[b.state] || a.playerName.localeCompare(b.playerName),
    );

    const count = (s: CoverageState) => rows.filter((r) => r.state === s).length;
    const enabled = count("enabled");

    return {
      generatedAt: new Date().toISOString(),
      rows,
      summary: {
        total: rows.length,
        enabled,
        silent: count("silent"),
        revoked: count("revoked"),
        never: count("never"),
        noAccount: count("no_account"),
        reachable: enabled,
        unreachable: rows.length - enabled,
      },
    };
  });

/**
 * Queue an in-app notification (and a push where still possible) asking the
 * selected players to re-enable notifications / reinstall the app. In-app
 * notifications reach players even when push is off, because they see them the
 * next time they open the app.
 */
export const nudgePlayersToEnableNotifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerIds: string[]; message?: string }) => {
    if (!Array.isArray(input?.playerIds) || input.playerIds.length === 0) {
      throw new Error("Select at least one player.");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["notifications.manage", "settings.manage"]);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: players, error } = await supabaseAdmin
      .from("players")
      .select("id, full_name, profile_id")
      .in("id", data.playerIds)
      .is("deleted_at", null);
    if (error) throw new Error(error.message);

    const withAccount = (players ?? []).filter((p) => !!p.profile_id);
    const skipped = (players ?? []).length - withAccount.length;
    if (withAccount.length === 0) {
      return { queued: 0, pushed: 0, skipped };
    }

    const title = "Turn on notifications";
    const message =
      data.message?.trim() ||
      "Please install the SHABANA FC app on your phone and allow notifications so you receive wellness and RPE reminders.";
    const now = new Date().toISOString();

    const { error: insErr } = await supabaseAdmin.from("notifications").insert(
      withAccount.map((p) => ({
        recipient_user_id: p.profile_id as string,
        type: "custom" as const,
        title,
        message,
        channel: "inapp" as const,
        status: "sent" as const,
        sent_at: now,
        related_type: "notification_coverage",
        metadata: { reason: "enable_notifications" },
      })),
    );
    if (insErr) throw new Error(insErr.message);

    const { notifyUserIds } = await import("@/lib/push-triggers.server");
    let pushed = 0;
    try {
      await notifyUserIds(
        withAccount.map((p) => p.profile_id as string),
        {
          title,
          body: message,
          url: "/mobile-app",
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
          tag: "enable-notifications",
        },
      );
      pushed = withAccount.length;
    } catch {
      pushed = 0;
    }

    return { queued: withAccount.length, pushed, skipped };
  });
