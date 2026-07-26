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
    // Identity is verified by requireSupabaseAuth. Use the admin client so that
    // fetching the caller's own role/permission metadata isn't blocked by the
    // admin-only SELECT policies on `roles`, `role_permissions`, `permissions`.
    // Every query below is hard-scoped to `userId`, so RLS bypass is safe.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [profileRes, playerRes, rolesRes, permsRes, modulesRes, seasonRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabaseAdmin
        .from("players")
        .select("id,deleted_at")
        .eq("profile_id", userId)
        .maybeSingle(),
      supabaseAdmin.from("user_roles").select("role:roles(key)").eq("user_id", userId),
      supabaseAdmin
        .from("user_roles")
        .select("role:roles(role_permissions(permission:permissions(key)))")
        .eq("user_id", userId),
      supabaseAdmin.from("module_settings").select("module_key,is_active").eq("is_active", true),
      supabaseAdmin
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
    supabase.rpc("touch_activity", { _user_id: userId }).then(
      () => {},
      () => {},
    );

    // Expose the caller's own player row even if soft-deleted so their personal
    // dashboards (wellness, correctives, sRPE) keep working; hard filtering
    // happens in staff-facing lists via RLS + explicit deleted_at filters.
    const playerRow = playerRes.data as { id: string; deleted_at: string | null } | null;

    return {
      user: {
        id: userId,
        email: (claims?.email as string | undefined) ?? profileRes.data?.email ?? null,
      },
      profile: profileRes.data ?? null,
      player: playerRow ? { id: playerRow.id } : null,
      roleKeys,
      permissionKeys,
      activeModules,
      currentSeason: seasonRes.data ?? null,
    };
  });
