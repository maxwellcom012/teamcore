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

type SupabaseCtx = Parameters<Parameters<typeof requireAnyPermission>[0] extends never ? never : never>[0];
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
  actionHref: "/wellness/today" | null;
  computed: boolean;
};

export const listMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyNotification[]> => {
    const { supabase, userId } = context;
    const today = new Date().toISOString().slice(0, 10);

    const [notificationsRes, moduleRes, playerRes, questionsRes] = await Promise.all([
      supabase
        .from("notifications")
        .select("id,title,message,type,module_key,status,created_at,opened_at")
        .eq("recipient_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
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
    if (moduleRes.error) throw new Error(moduleRes.error.message);
    if (playerRes.error) throw new Error(playerRes.error.message);
    if (questionsRes.error) throw new Error(questionsRes.error.message);

    const rows: MyNotification[] = (notificationsRes.data ?? []).map((n) => ({
      id: n.id as string,
      title: n.title as string,
      message: n.message as string,
      type: n.type as string,
      module_key: (n.module_key as string | null) ?? null,
      status: n.status as string,
      created_at: n.created_at as string,
      opened_at: (n.opened_at as string | null) ?? null,
      actionHref: n.type === "wellness_reminder" ? "/wellness/today" : null,
      computed: false,
    }));

    const player = playerRes.data as { id: string; first_name?: string | null; full_name?: string | null } | null;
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
    const { error } = await supabase
      .from("notifications")
      .update({ status: "opened", opened_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("recipient_user_id", userId);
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
    (input: { q?: string; type?: string; module_key?: string; status?: "active" | "inactive" | "all" } | undefined) =>
      input ?? {},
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
    (input: { q?: string; type?: string; module_key?: string; status?: "active" | "inactive" | "all" } | undefined) =>
      input ?? {},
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
      supabase.from("notification_templates").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("notification_schedules").select("id", { count: "exact", head: true }),
      supabase.from("notification_schedules").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("notifications").select("id", { count: "exact", head: true }).gte("created_at", startIso),
      supabase.from("notifications").select("id", { count: "exact", head: true }),
      supabase.from("notifications").select("id", { count: "exact", head: true }).not("opened_at", "is", null),
      supabase
        .from("notifications")
        .select("id,title,message,type,status,module_key,created_at,sent_at,opened_at,recipient_user_id")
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
