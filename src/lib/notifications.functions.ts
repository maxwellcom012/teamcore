import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import type {
  ScheduleInput,
  TemplateInput,
} from "@/lib/notifications.shared";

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