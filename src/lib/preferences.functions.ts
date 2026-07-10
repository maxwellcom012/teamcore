import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ThemeMode = "light" | "dark" | "system";
export type Preferences = {
  user_id: string;
  theme: ThemeMode;
  language: string | null;
  timezone: string | null;
  date_format: string | null;
  push_enabled: boolean;
  email_enabled: boolean;
  inapp_enabled: boolean;
  sound_enabled: boolean;
  vibration_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
};

export const getMyPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("user_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (!data) {
      // Insert defaults on first read
      const defaults = {
        user_id: userId,
        theme: "system" as const,
        language: "en",
        timezone: "UTC",
        date_format: "yyyy-MM-dd",
        push_enabled: true,
        email_enabled: true,
        inapp_enabled: true,
        sound_enabled: true,
        vibration_enabled: true,
        quiet_hours_start: null,
        quiet_hours_end: null,
      };
      const { data: created, error: e2 } = await supabase
        .from("user_preferences")
        .insert(defaults)
        .select("*")
        .single();
      if (e2) throw new Error(e2.message);
      return created as unknown as Preferences;
    }
    return data as unknown as Preferences;
  });

export const updateMyPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: Partial<Omit<Preferences, "user_id">>) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("user_preferences")
      .upsert({ user_id: userId, ...data }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
