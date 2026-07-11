import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type MeSeason = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
} | null;

export type Me = {
  user: { id: string; email: string | null };
  profile: {
    id: string;
    email: string | null;
    full_name: string | null;
    display_name: string | null;
    avatar_url: string | null;
    phone: string | null;
    locale: string | null;
    timezone: string | null;
    status: string;
  } | null;
  player: { id: string } | null;
  roleKeys: string[];
  permissionKeys: string[];
  activeModules: string[];
  currentSeason: MeSeason;
};

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Me> => {
    const { supabase, userId, claims } = context;

    const [profileRes, playerRes, rolesRes, permsRes, modulesRes, seasonRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase
        .from("players")
        .select("id")
        .eq("profile_id", userId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("role:roles(key)")
        .eq("user_id", userId),
      supabase
        .from("user_roles")
        .select("role:roles(role_permissions(permission:permissions(key)))")
        .eq("user_id", userId),
      supabase
        .from("module_settings")
        .select("module_key,is_active")
        .eq("is_active", true),
      supabase
        .from("seasons")
        .select("id,name,start_date,end_date")
        .eq("is_current", true)
        .is("deleted_at", null)
        .maybeSingle(),
    ]);

    const roleKeys = (rolesRes.data ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => r.role?.key)
      .filter(Boolean) as string[];

    const permissionKeys = Array.from(
      new Set(
        (permsRes.data ?? []).flatMap(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (r: any) =>
            r.role?.role_permissions?.map(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (rp: any) => rp.permission?.key,
            ) ?? [],
        ),
      ),
    ).filter(Boolean) as string[];

    const activeModules = (modulesRes.data ?? []).map((m) => m.module_key as string);

    // Update last_activity_at (fire-and-forget)
    supabase.rpc("touch_activity", { _user_id: userId }).then(() => {}, () => {});

    return {
      user: {
        id: userId,
        email: (claims?.email as string | undefined) ?? profileRes.data?.email ?? null,
      },
      profile: profileRes.data ?? null,
      player: playerRes.data ? { id: playerRes.data.id as string } : null,
      roleKeys,
      permissionKeys,
      activeModules,
      currentSeason: seasonRes.data ?? null,
    };
  });
