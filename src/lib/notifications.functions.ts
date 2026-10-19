import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import {
  computeNextExecution,
  computePreviousOccurrence,
  renderTemplate,
  scheduleOccurrenceKey,
  type ScheduleAudience,
  type ScheduleInput,
  type TemplateInput,
} from "@/lib/notifications.shared";
import type { Database } from "@/integrations/supabase/types";
import { safeCommunicationLink } from "@/lib/communications.shared";

type NotificationType = Database["public"]["Enums"]["notification_type"];
type NotificationChannel = Database["public"]["Enums"]["notification_channel"];
type ModuleKey = Database["public"]["Enums"]["module_key"];

export type MyNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  module_key: string | null;
  status: string;
  created_at: string;
  opened_at: string | null;
  actionHref: string | null;
  computed: boolean;
  priority?: string;
  acknowledged_at?: string | null;
  archived_at?: string | null;
  is_starred?: boolean;
  sender_name?: string | null;
};

export const listMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyNotification[]> => {
    const { supabase, userId } = context;
    const today = new Date().toISOString().slice(0, 10);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [notificationsRes, urgentRes, moduleRes, playerRes, questionsRes] = await Promise.all([
      supabase
        .from("notifications")
        .select("id,title,message,type,module_key,status,created_at,opened_at,related_type,priority,acknowledged_at,archived_at,is_starred,action_url,sender_name")
        .eq("recipient_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase.from("notifications").select("id,title,message,type,module_key,status,created_at,opened_at,related_type,priority,acknowledged_at,archived_at,is_starred,action_url,sender_name").eq("recipient_user_id",userId).eq("priority","urgent").is("acknowledged_at",null).order("created_at",{ascending:true}),
      supabaseAdmin
        .from("module_settings")
        .select("is_active")
        .eq("module_key", "wellness")
        .maybeSingle(),
      supabase
        .from("players")
        .select("id,first_name,full_name")
        .eq("profile_id", userId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("wellness_questions")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

    if (notificationsRes.error) throw new Error(notificationsRes.error.message);
    if (urgentRes.error) throw new Error(urgentRes.error.message);
    if (moduleRes.error) throw new Error(moduleRes.error.message);
    if (playerRes.error) throw new Error(playerRes.error.message);
    if (questionsRes.error) throw new Error(questionsRes.error.message);

    const combined = [...new Map([...(notificationsRes.data ?? []),...(urgentRes.data ?? [])].map(n=>[n.id,n])).values()].sort((a,b)=>b.created_at.localeCompare(a.created_at));
    const rows: MyNotification[] = combined.map((n) => ({
      id: n.id as string,
      title: n.title as string,
      message: n.message as string,
      type: n.type as string,
      module_key: (n.module_key as string | null) ?? null,
      status: n.status as string,
      created_at: n.created_at as string,
      opened_at: (n.opened_at as string | null) ?? null,
      priority: n.priority,
      acknowledged_at: n.acknowledged_at,
      archived_at: n.archived_at,
      is_starred: n.is_starred,
      sender_name: n.sender_name,
      actionHref:
        n.action_url ? (() => { try { return safeCommunicationLink(n.action_url); } catch { return null; } })() : n.type === "wellness_reminder"
          ? "/wellness/today"
          : n.related_type === "clip_playlist"
            ? "/video-library"
            : null,
      computed: false,
    }));

    const player = playerRes.data as {
      id: string;
      first_name?: string | null;
      full_name?: string | null;
    } | null;
    const wellnessActive = !!moduleRes.data?.is_active;
    const hasQuestions = (questionsRes.count ?? 0) > 0;

    if (wellnessActive && player && hasQuestions) {
      const { data: todaySubmission, error: submissionError } = await supabase
        .from("wellness_submissions")
        .select("id")
        .eq("player_id", player.id)
        .eq("submission_date", today)
        .maybeSingle();
      if (submissionError) throw new Error(submissionError.message);

      if (!todaySubmission) {
        const firstName = player.first_name || player.full_name?.split(/\s+/)[0] || "there";
        rows.unshift({
          id: `wellness-reminder-${today}`,
          title: "Daily wellness check-in",
          message: `Hi ${firstName}, please complete your wellness check-in for today.`,
          type: "wellness_reminder",
          module_key: "wellness",
          status: "pending",
          created_at: new Date().toISOString(),
          opened_at: null,
          actionHref: "/wellness/today",
          computed: true,
        });
      }
    }

    return rows;
  });

export const markNotificationOpened = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.rpc("update_my_notification",{_id:data.id,_action:"read"});
    if (error) throw new Error(error.message);
    return { ok: true };
  });
/* -------------------- Templates Admin -------------------- */

export type NotificationTemplateRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  type: string;
  module_key: string | null;
  title_template: string;
  message_template: string;
  default_channels: string[];
  supported_variables: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

const READ_PERMS = ["notifications.view", "notifications.manage"];

export const listNotificationTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (
      input:
        | { q?: string; type?: string; module_key?: string; status?: "active" | "inactive" | "all" }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<NotificationTemplateRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    let q = supabase
      .from("notification_templates")
      .select(
        "id,key,name,description,type,module_key,title_template,message_template,default_channels,supported_variables,is_active,created_at,updated_at",
      )
      .order("name", { ascending: true });
    if (data.q) {
      const term = `%${data.q}%`;
      q = q.or(`name.ilike.${term},key.ilike.${term},description.ilike.${term}`);
    }
    if (data.type) q = q.eq("type", data.type as never);
    if (data.module_key) q = q.eq("module_key", data.module_key as never);
    if (data.status === "active") q = q.eq("is_active", true);
    if (data.status === "inactive") q = q.eq("is_active", false);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as NotificationTemplateRow[];
  });

export const getNotificationTemplate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<NotificationTemplateRow> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    const { data: row, error } = await supabase
      .from("notification_templates")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Template not found");
    return row as NotificationTemplateRow;
  });

export const createNotificationTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: TemplateInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");
    const { data: row, error } = await supabase
      .from("notification_templates")
      .insert({
        key: data.key,
        name: data.name,
        description: data.description,
        type: data.type,
        module_key: data.module_key,
        title_template: data.title_template,
        message_template: data.message_template,
        default_channels: data.default_channels,
        supported_variables: data.supported_variables,
        is_active: data.is_active,
        created_by: userId,
        updated_by: userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

export const updateNotificationTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: TemplateInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");
    const { id, ...rest } = data;
    const { error } = await supabase
      .from("notification_templates")
      .update({
        key: rest.key,
        name: rest.name,
        description: rest.description,
        type: rest.type,
        module_key: rest.module_key,
        title_template: rest.title_template,
        message_template: rest.message_template,
        default_channels: rest.default_channels,
        supported_variables: rest.supported_variables,
        is_active: rest.is_active,
        updated_by: userId,
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Schedules Admin -------------------- */

export type NotificationScheduleRow = {
  id: string;
  name: string;
  type: string;
  module_key: string | null;
  template_id: string | null;
  reminder_times: string[];
  days_of_week: number[];
  timezone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  template?: { id: string; name: string; key: string } | null;
};

export const listNotificationSchedules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (
      input:
        | { q?: string; type?: string; module_key?: string; status?: "active" | "inactive" | "all" }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<NotificationScheduleRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    let q = supabase
      .from("notification_schedules")
      .select(
        "id,name,type,module_key,template_id,reminder_times,days_of_week,timezone,is_active,created_at,updated_at,template:notification_templates(id,name,key)",
      )
      .order("name", { ascending: true });
    if (data.q) q = q.ilike("name", `%${data.q}%`);
    if (data.type) q = q.eq("type", data.type as never);
    if (data.module_key) q = q.eq("module_key", data.module_key as never);
    if (data.status === "active") q = q.eq("is_active", true);
    if (data.status === "inactive") q = q.eq("is_active", false);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as NotificationScheduleRow[];
  });

export const getNotificationSchedule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<NotificationScheduleRow> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    const { data: row, error } = await supabase
      .from("notification_schedules")
      .select(
        "id,name,type,module_key,template_id,reminder_times,days_of_week,timezone,is_active,created_at,updated_at,template:notification_templates(id,name,key)",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Schedule not found");
    return row as unknown as NotificationScheduleRow;
  });

export const createNotificationSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: ScheduleInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");
    const { data: row, error } = await supabase
      .from("notification_schedules")
      .insert({
        name: data.name,
        type: data.type,
        module_key: data.module_key,
        template_id: data.template_id,
        reminder_times: data.reminder_times,
        days_of_week: data.days_of_week,
        timezone: data.timezone,
        is_active: data.is_active,
        created_by: userId,
        updated_by: userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

export const updateNotificationSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: ScheduleInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");
    const { id, ...rest } = data;
    const { error } = await supabase
      .from("notification_schedules")
      .update({
        name: rest.name,
        type: rest.type,
        module_key: rest.module_key,
        template_id: rest.template_id,
        reminder_times: rest.reminder_times,
        days_of_week: rest.days_of_week,
        timezone: rest.timezone,
        is_active: rest.is_active,
        updated_by: userId,
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Admin dashboard -------------------- */

export type NotificationRecipientInfo = {
  id: string;
  name: string | null;
  roles: string[];
};

export type NotificationAdminRecent = {
  id: string;
  title: string;
  message: string;
  type: string;
  status: string;
  module_key: string | null;
  created_at: string;
  sent_at: string | null;
  opened_at: string | null;
  recipient_user_id: string;
  recipient: NotificationRecipientInfo | null;
};

export type NotificationsAdminSummary = {
  templates: { total: number; active: number };
  schedules: { total: number; active: number };
  notificationsToday: number;
  total_notifications: number;
  sent_count: number;
  opened_count: number;
  open_rate_pct: number;
  recent: NotificationAdminRecent[];
};

export const getNotificationsAdminSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NotificationsAdminSummary> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startIso = startOfDay.toISOString();

    const [tTotal, tActive, sTotal, sActive, nToday, nTotal, nOpened, recent] = await Promise.all([
      supabase.from("notification_templates").select("id", { count: "exact", head: true }),
      supabase
        .from("notification_templates")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      supabase.from("notification_schedules").select("id", { count: "exact", head: true }),
      supabase
        .from("notification_schedules")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .gte("created_at", startIso),
      supabase.from("notifications").select("id", { count: "exact", head: true }),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .not("opened_at", "is", null),
      supabase
        .from("notifications")
        .select(
          "id,title,message,type,status,module_key,created_at,sent_at,opened_at,recipient_user_id",
        )
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    for (const r of [tTotal, tActive, sTotal, sActive, nToday, nTotal, nOpened, recent]) {
      if (r.error) throw new Error(r.error.message);
    }

    const recentRows = recent.data ?? [];
    const recipientIds = Array.from(new Set(recentRows.map((r) => r.recipient_user_id as string)));
    const profileMap = new Map<string, { name: string | null }>();
    const roleMap = new Map<string, string[]>();

    if (recipientIds.length) {
      const [profilesRes, userRolesRes] = await Promise.all([
        supabase.from("profiles").select("id,full_name,display_name,email").in("id", recipientIds),
        supabase.from("user_roles").select("user_id,role:roles(name)").in("user_id", recipientIds),
      ]);
      if (profilesRes.error) throw new Error(profilesRes.error.message);
      if (userRolesRes.error) throw new Error(userRolesRes.error.message);
      for (const p of profilesRes.data ?? []) {
        profileMap.set(p.id as string, {
          name:
            (p.full_name as string | null) ??
            (p.display_name as string | null) ??
            (p.email as string | null),
        });
      }
      for (const ur of (userRolesRes.data ?? []) as Array<{
        user_id: string;
        role: { name: string } | null;
      }>) {
        const arr = roleMap.get(ur.user_id) ?? [];
        if (ur.role?.name) arr.push(ur.role.name);
        roleMap.set(ur.user_id, arr);
      }
    }

    const total = nTotal.count ?? 0;
    const opened = nOpened.count ?? 0;
    const sent = Math.max(total - opened, 0);
    const openRate = total > 0 ? Math.round((opened / total) * 1000) / 10 : 0;

    const enrichedRecent: NotificationAdminRecent[] = recentRows.map((n) => {
      const rid = n.recipient_user_id as string;
      const p = profileMap.get(rid);
      return {
        id: n.id as string,
        title: n.title as string,
        message: n.message as string,
        type: n.type as string,
        status: n.status as string,
        module_key: (n.module_key as string | null) ?? null,
        created_at: n.created_at as string,
        sent_at: (n.sent_at as string | null) ?? null,
        opened_at: (n.opened_at as string | null) ?? null,
        recipient_user_id: rid,
        recipient: {
          id: rid,
          name: p?.name ?? null,
          roles: roleMap.get(rid) ?? [],
        },
      };
    });

    return {
      templates: { total: tTotal.count ?? 0, active: tActive.count ?? 0 },
      schedules: { total: sTotal.count ?? 0, active: sActive.count ?? 0 },
      notificationsToday: nToday.count ?? 0,
      total_notifications: total,
      sent_count: sent,
      opened_count: opened,
      open_rate_pct: openRate,
      recent: enrichedRecent,
    };
  });

/* -------------------- Dispatcher -------------------- */

type ScheduleRow = {
  id: string;
  name: string;
  type: NotificationType;
  module_key: ModuleKey | null;
  template_id: string | null;
  reminder_times: string[];
  days_of_week: number[];
  timezone: string | null;
  is_active: boolean;
  audience: unknown;
  template: {
    id: string;
    title_template: string;
    message_template: string;
    default_channels: NotificationChannel[];
    module_key: ModuleKey | null;
    type: NotificationType;
  } | null;
};

async function resolveAudience(
  // biome-ignore lint/suspicious/noExplicitAny: pass-through supabase client
  supabase: any,
  audience: ScheduleAudience | null,
): Promise<string[]> {
  if (!audience) return [];
  if (audience.user_ids?.length) return Array.from(new Set(audience.user_ids));
  if (audience.role_keys?.length) {
    const { data, error } = await supabase
      .from("user_roles")
      .select("user_id,role:roles!inner(key)")
      .in("role.key", audience.role_keys);
    if (error) throw new Error(error.message);
    return Array.from(new Set((data ?? []).map((r: { user_id: string }) => r.user_id)));
  }
  if (audience.all_players) {
    const { data, error } = await supabase
      .from("players")
      .select("profile_id")
      .is("deleted_at", null)
      .not("profile_id", "is", null);
    if (error) throw new Error(error.message);
    return Array.from(
      new Set(
        (data ?? [])
          .map((r: { profile_id: string | null }) => r.profile_id)
          .filter((v: string | null): v is string => !!v),
      ),
    );
  }
  if (audience.all_users) {
    const { data, error } = await supabase.from("profiles").select("id");
    if (error) throw new Error(error.message);
    return Array.from(new Set((data ?? []).map((r: { id: string }) => r.id)));
  }
  return [];
}

function parseAudience(raw: unknown): ScheduleAudience | null {
  if (!raw || typeof raw !== "object") return null;
  return raw as ScheduleAudience;
}

export type DispatchResult = {
  schedules_processed: number;
  notifications_created: number;
  errors: Array<{ schedule_id: string; message: string }>;
};

export const dispatchDueNotifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DispatchResult> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");

    const { data: schedules, error } = await supabase
      .from("notification_schedules")
      .select(
        "id,name,type,module_key,template_id,reminder_times,days_of_week,timezone,is_active,audience," +
          "template:notification_templates(id,title_template,message_template,default_channels,module_key,type)",
      )
      .eq("is_active", true);
    if (error) throw new Error(error.message);

    const now = new Date();
    const result: DispatchResult = {
      schedules_processed: 0,
      notifications_created: 0,
      errors: [],
    };

    for (const s of (schedules ?? []) as unknown as ScheduleRow[]) {
      result.schedules_processed++;
      try {
        const occurrence = computePreviousOccurrence(s.reminder_times, s.days_of_week, now);
        if (!occurrence) continue;

        // Only fire if the occurrence is within the last hour — treats stale
        // occurrences (dispatcher hasn't run in days) as already-missed.
        if (now.getTime() - occurrence.getTime() > 60 * 60 * 1000) continue;

        const dedupeKey = scheduleOccurrenceKey(s.id, occurrence);
        const { data: existing, error: exErr } = await supabase
          .from("notifications")
          .select("id")
          .eq("completion_key", dedupeKey)
          .limit(1);
        if (exErr) throw new Error(exErr.message);
        if (existing && existing.length > 0) continue;

        const audience = parseAudience(s.audience);
        const recipientIds = await resolveAudience(supabase, audience);
        if (recipientIds.length === 0) continue;

        // Fetch recipient names for placeholder rendering
        const { data: profiles, error: pErr } = await supabase
          .from("profiles")
          .select("id,full_name,display_name,email")
          .in("id", recipientIds);
        if (pErr) throw new Error(pErr.message);
        const nameById = new Map<string, string>();
        for (const p of profiles ?? []) {
          nameById.set(
            p.id as string,
            (p.full_name as string | null) ??
              (p.display_name as string | null) ??
              (p.email as string | null) ??
              "there",
          );
        }

        const channel: NotificationChannel =
          s.template?.default_channels?.[0] ?? ("inapp" as NotificationChannel);
        const type: NotificationType = s.template?.type ?? s.type;
        const moduleKey: ModuleKey | null = s.template?.module_key ?? s.module_key;
        const titleTpl = s.template?.title_template ?? s.name;
        const messageTpl = s.template?.message_template ?? "";

        const nowIso = occurrence.toISOString();
        const rows = recipientIds.map((rid) => {
          const vars = {
            recipient_name: nameById.get(rid) ?? "there",
            schedule_name: s.name,
            date: occurrence.toISOString().slice(0, 10),
            time: occurrence.toTimeString().slice(0, 5),
          };
          return {
            recipient_user_id: rid,
            title: renderTemplate(titleTpl, vars) || s.name,
            message: renderTemplate(messageTpl, vars),
            type,
            module_key: moduleKey,
            channel,
            status: "sent" as Database["public"]["Enums"]["notification_status"],
            template_id: s.template_id,
            schedule_id: s.id,
            scheduled_for: nowIso,
            sent_at: new Date().toISOString(),
            completion_key: dedupeKey,
            variables: vars,
          };
        });

        const { data: inserted, error: insErr } = await supabase
          .from("notifications")
          .insert(rows)
          .select("id");
        if (insErr) throw new Error(insErr.message);
        result.notifications_created += inserted?.length ?? 0;
      } catch (e) {
        result.errors.push({
          schedule_id: s.id,
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return result;
  });

/* -------------------- Preview -------------------- */

export type SchedulePreview = {
  schedule: {
    id: string;
    name: string;
    is_active: boolean;
    reminder_times: string[];
    days_of_week: number[];
    next_execution_at: string | null;
  };
  estimated_recipients: number;
  sample_notifications: Array<{
    recipient_user_id: string;
    recipient_name: string | null;
    title: string;
    message: string;
  }>;
};

export const previewNotificationSchedule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { scheduleId: string }) => input)
  .handler(async ({ data, context }): Promise<SchedulePreview> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);

    const { data: schedule, error } = await supabase
      .from("notification_schedules")
      .select(
        "id,name,is_active,reminder_times,days_of_week,audience,module_key,type,template_id," +
          "template:notification_templates(title_template,message_template)",
      )
      .eq("id", data.scheduleId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!schedule) throw new Error("Schedule not found");

    const s = schedule as unknown as {
      id: string;
      name: string;
      is_active: boolean;
      reminder_times: string[];
      days_of_week: number[];
      audience: unknown;
      template: { title_template: string; message_template: string } | null;
    };

    const audience = parseAudience(s.audience);
    const recipients = await resolveAudience(supabase, audience);

    const sampleIds = recipients.slice(0, 3);
    const nameById = new Map<string, string | null>();
    if (sampleIds.length) {
      const { data: profs, error: pErr } = await supabase
        .from("profiles")
        .select("id,full_name,display_name,email")
        .in("id", sampleIds);
      if (pErr) throw new Error(pErr.message);
      for (const p of profs ?? []) {
        nameById.set(
          p.id as string,
          (p.full_name as string | null) ??
            (p.display_name as string | null) ??
            (p.email as string | null),
        );
      }
    }

    const now = new Date();
    const occurrence = computePreviousOccurrence(s.reminder_times, s.days_of_week, now) ?? now;
    const titleTpl = s.template?.title_template ?? s.name;
    const messageTpl = s.template?.message_template ?? "";
    const samples = sampleIds.map((rid) => {
      const vars = {
        recipient_name: nameById.get(rid) ?? "there",
        schedule_name: s.name,
        date: occurrence.toISOString().slice(0, 10),
        time: occurrence.toTimeString().slice(0, 5),
      };
      return {
        recipient_user_id: rid,
        recipient_name: nameById.get(rid) ?? null,
        title: renderTemplate(titleTpl, vars) || s.name,
        message: renderTemplate(messageTpl, vars),
      };
    });

    const next = computeNextExecution(s.reminder_times, s.days_of_week, now);
    return {
      schedule: {
        id: s.id,
        name: s.name,
        is_active: s.is_active,
        reminder_times: s.reminder_times,
        days_of_week: s.days_of_week,
        next_execution_at: next ? next.toISOString() : null,
      },
      estimated_recipients: recipients.length,
      sample_notifications: samples,
    };
  });

/* -------------------- Dispatcher status + execution history -------------------- */

export type DispatcherStatus = {
  active_schedules: number;
  disabled_schedules: number;
  notifications_today: number;
  notifications_this_week: number;
  open_rate_pct: number;
  last_dispatcher_run_at: string | null;
  recent_executions: Array<{
    schedule_id: string;
    schedule_name: string | null;
    template_name: string | null;
    executed_at: string;
    recipients: number;
  }>;
};

export const getDispatcherStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DispatcherStatus> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [sActive, sDisabled, nToday, nWeek, nTotal, nOpened, execRows, lastRun] =
      await Promise.all([
        supabase
          .from("notification_schedules")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true),
        supabase
          .from("notification_schedules")
          .select("id", { count: "exact", head: true })
          .eq("is_active", false),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .gte("created_at", startOfDay.toISOString()),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .gte("created_at", weekAgo.toISOString()),
        supabase.from("notifications").select("id", { count: "exact", head: true }),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .not("opened_at", "is", null),
        supabase
          .from("notifications")
          .select(
            "schedule_id,scheduled_for,completion_key," +
              "schedule:notification_schedules(name,template:notification_templates(name))",
          )
          .not("schedule_id", "is", null)
          .not("completion_key", "is", null)
          .order("scheduled_for", { ascending: false })
          .limit(200),
        supabase
          .from("notifications")
          .select("sent_at")
          .not("schedule_id", "is", null)
          .not("sent_at", "is", null)
          .order("sent_at", { ascending: false })
          .limit(1),
      ]);

    for (const r of [sActive, sDisabled, nToday, nWeek, nTotal, nOpened, execRows, lastRun]) {
      if (r.error) throw new Error(r.error.message);
    }

    const total = nTotal.count ?? 0;
    const opened = nOpened.count ?? 0;
    const openRate = total > 0 ? Math.round((opened / total) * 1000) / 10 : 0;

    // Group execution rows by (schedule_id, completion_key) — one execution per key.
    type ExecRow = {
      schedule_id: string;
      scheduled_for: string | null;
      completion_key: string | null;
      schedule: { name: string | null; template: { name: string | null } | null } | null;
    };
    const grouped = new Map<
      string,
      {
        schedule_id: string;
        schedule_name: string | null;
        template_name: string | null;
        executed_at: string;
        recipients: number;
      }
    >();
    for (const row of (execRows.data ?? []) as unknown as ExecRow[]) {
      const key = `${row.schedule_id}:${row.completion_key}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.recipients++;
      } else {
        grouped.set(key, {
          schedule_id: row.schedule_id,
          schedule_name: row.schedule?.name ?? null,
          template_name: row.schedule?.template?.name ?? null,
          executed_at: row.scheduled_for ?? "",
          recipients: 1,
        });
      }
    }
    const executions = Array.from(grouped.values())
      .sort((a, b) => (a.executed_at < b.executed_at ? 1 : -1))
      .slice(0, 20);

    const lastRunAt = (lastRun.data?.[0]?.sent_at as string | undefined) ?? null;

    return {
      active_schedules: sActive.count ?? 0,
      disabled_schedules: sDisabled.count ?? 0,
      notifications_today: nToday.count ?? 0,
      notifications_this_week: nWeek.count ?? 0,
      open_rate_pct: openRate,
      last_dispatcher_run_at: lastRunAt,
      recent_executions: executions,
    };
  });

/** Permanent delete of a notification template. Refuses when schedules still use it. */
export const deleteNotificationTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");
    const { count } = await supabase
      .from("notification_schedules")
      .select("id", { count: "exact", head: true })
      .eq("template_id", data.id);
    if ((count ?? 0) > 0) {
      throw new Error("This template is still used by a schedule. Remove the schedule first.");
    }
    const { error } = await supabase.from("notification_templates").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Permanent delete of a notification schedule. */
export const deleteNotificationSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "notifications.manage");
    const { error } = await supabase.from("notification_schedules").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
