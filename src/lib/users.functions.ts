import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function requirePermission(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  key: string,
) {
  const { data, error } = await supabase.rpc("has_permission", {
    _user_id: userId,
    _permission_key: key,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Forbidden: missing permission "${key}"`);
}

export type UserListItem = {
  id: string;
  email: string | null;
  full_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  status: string;
  last_login_at: string | null;
  roles: { id: string; key: string; name: string }[];
  player_link: "none" | "active" | "archived";
};


export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { q?: string; status?: string; role?: string }) => input ?? {})
  .handler(async ({ data, context }): Promise<UserListItem[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "users.view");

    let query = supabase
      .from("profiles")
      .select("id,email,full_name,display_name,avatar_url,status,last_login_at")
      .order("created_at", { ascending: false });

    if (data.status && data.status !== "all") {
      query = query.eq("status", data.status as "active" | "invited" | "suspended" | "archived");
    }
    if (data.q) {
      const like = `%${data.q}%`;
      query = query.or(`email.ilike.${like},full_name.ilike.${like},display_name.ilike.${like}`);
    }

    const { data: rows, error } = await query.limit(500);
    if (error) throw new Error(error.message);

    const ids = (rows ?? []).map((r: { id: string }) => r.id);
    const rolesByUser = new Map<string, { id: string; key: string; name: string }[]>();
    if (ids.length) {
      const { data: urRows, error: urErr } = await supabase
        .from("user_roles")
        .select("user_id,role:roles(id,key,name)")
        .in("user_id", ids);
      if (urErr) throw new Error(urErr.message);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (urRows ?? []).forEach((ur: any) => {
        if (!ur.role) return;
        const list = rolesByUser.get(ur.user_id) ?? [];
        list.push(ur.role);
        rolesByUser.set(ur.user_id, list);
      });
    }

    const playerLink = new Map<string, "active" | "archived">();
    if (ids.length) {
      const { data: plRows } = await supabase
        .from("players")
        .select("profile_id,deleted_at")
        .in("profile_id", ids);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (plRows ?? []).forEach((p: any) => {
        if (!p.profile_id) return;
        if (!p.deleted_at) playerLink.set(p.profile_id, "active");
        else if (!playerLink.has(p.profile_id)) playerLink.set(p.profile_id, "archived");
      });
    }

    let out: UserListItem[] = (rows ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (r: any) => ({
        id: r.id,
        email: r.email,
        full_name: r.full_name,
        display_name: r.display_name,
        avatar_url: r.avatar_url,
        status: r.status,
        last_login_at: r.last_login_at,
        roles: rolesByUser.get(r.id) ?? [],
        player_link: playerLink.get(r.id) ?? "none",
      }),
    );


    if (data.role) {
      out = out.filter((u) => u.roles.some((r) => r.key === data.role));
    }
    return out;
  });

export const getUser = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "users.view");
    const { data: row, error } = await supabase
      .from("profiles")
      .select(
        "id,email,full_name,display_name,avatar_url,phone,status,last_login_at,last_activity_at,login_count",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    const { data: urRows, error: urErr } = await supabase
      .from("user_roles")
      .select("role:roles(id,key,name,is_system)")
      .eq("user_id", data.id);
    if (urErr) throw new Error(urErr.message);
    return {
      ...row,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      user_roles: (urRows ?? []).map((ur: any) => ({ role: ur.role })).filter((ur) => ur.role),
    };
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      full_name?: string | null;
      display_name?: string | null;
      phone?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "users.manage");
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: data.full_name ?? null,
        display_name: data.display_name ?? null,
        phone: data.phone ?? null,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const assignRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; roleId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");
    const { error } = await supabase
      .from("user_roles")
      .insert({ user_id: data.userId, role_id: data.roleId, assigned_by: userId });
    if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    return { ok: true };
  });

export const revokeRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; roleId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");

    // Last-admin safeguard: if revoking the "admin" role, ensure at least one
    // other active admin remains, and prevent self-demotion of the final admin.
    const { data: role } = await supabase
      .from("roles")
      .select("key")
      .eq("id", data.roleId)
      .maybeSingle();

    if (role?.key === "admin") {
      const { data: adminRoleRows } = await supabase
        .from("user_roles")
        .select("user_id,role:roles!inner(key)")
        .eq("role.key", "admin");

      const adminUserIds = Array.from(
        new Set((adminRoleRows ?? []).map((r: any) => r.user_id as string)),
      );
      let activeAdminIds = new Set<string>();
      if (adminUserIds.length) {
        const { data: activeProfiles } = await supabase
          .from("profiles")
          .select("id")
          .in("id", adminUserIds)
          .eq("status", "active");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        activeAdminIds = new Set((activeProfiles ?? []).map((p: any) => p.id as string));
      }
      activeAdminIds.delete(data.userId);
      if (activeAdminIds.size === 0) {
        throw new Error(
          data.userId === userId
            ? "You cannot remove your own admin role — you are the last active administrator."
            : "Cannot remove admin role from the last active administrator.",
        );
      }
    }

    const { error } = await supabase
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .eq("role_id", data.roleId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deactivateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "users.manage");

    if (data.id === userId) {
      throw new Error("You cannot deactivate your own account.");
    }

    // Prevent deactivating the last active admin
    const { data: target } = await supabase
      .from("user_roles")
      .select("role:roles(key)")
      .eq("user_id", data.id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const isAdmin = (target ?? []).some((r: any) => r.role?.key === "admin");
    if (isAdmin) {
      const { data: adminRoleRows } = await supabase
        .from("user_roles")
        .select("user_id,role:roles!inner(key)")
        .eq("role.key", "admin");

      const adminUserIds = Array.from(
        new Set((adminRoleRows ?? []).map((r: any) => r.user_id as string)),
      );
      let activeCount = 0;
      if (adminUserIds.length) {
        const { count } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .in("id", adminUserIds)
          .eq("status", "active");
        activeCount = count ?? 0;
      }
      if (activeCount <= 1) {
        throw new Error("Cannot deactivate the last active administrator.");
      }
    }

    const { error } = await supabase
      .from("profiles")
      .update({ status: "suspended" as const })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reactivateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "users.manage");
    const { error } = await supabase
      .from("profiles")
      .update({ status: "active" as const })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; password: string }) => {
    if (!input?.id) throw new Error("User id required");
    if (typeof input.password !== "string" || input.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    if (input.password.length > 128) {
      throw new Error("Password must be at most 128 characters");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "users.manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.id, {
      password: data.password,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
