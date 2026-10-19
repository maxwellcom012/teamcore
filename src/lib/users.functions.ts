import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeUserFilters, assertAccountRemoval, assertPermanentDeletion, type UserDirectoryFilters } from "./users-directory";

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
  player: { jersey_number: number | null; position: string | null } | null;
};


export type UserDirectory = {
  rows: UserListItem[]; totalCount: number; totalPages: number; page: number; pageSize: number;
  summary: { total: number; staff: number; players: number; pending: number; archived: number };
};
export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: UserDirectoryFilters) => normalizeUserFilters(input ?? {}))
  .handler(async ({ data, context }): Promise<UserDirectory> => {
    await requirePermission(context.supabase, context.userId, "users.view");
    const result = await context.supabase.rpc("users_directory", { _filters: data });
    if (result.error) throw new Error(result.error.message);
    return result.data as unknown as UserDirectory;
  });

async function protectRemoval(supabase: any, caller: string, target: string) {
  const { data, error } = await supabase.from("user_roles").select("user_id,role:roles!inner(key)").eq("role.key", "admin");
  if (error) throw new Error(error.message);
  const ids = Array.from(new Set<string>((data ?? []).map((r: any) => r.user_id)));
  let activeIds: string[] = [];
  if (ids.length) {
    const result = await supabase.from("profiles").select("id").in("id", ids).eq("status", "active");
    if (result.error) throw new Error(result.error.message);
    activeIds = (result.data ?? []).map((p: any) => p.id);
  }
  assertAccountRemoval(caller, target, ids.includes(target), activeIds.filter((id) => id !== target).length);
}

export const getUserDependencies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "users.manage");
    const result = await context.supabase.rpc("user_account_dependencies", { _id: data.id });
    if (result.error) throw new Error(result.error.message);
    return result.data as unknown as { table: string; column: string; count: number }[];
  });

export const archiveUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; removeLogin?: boolean }) => input)
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "users.manage");
    await protectRemoval(context.supabase, context.userId, data.id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const banned = await supabaseAdmin.auth.admin.updateUserById(data.id, { ban_duration: "876000h" });
    if (banned.error) throw new Error(banned.error.message);
    const archived = await context.supabase.from("profiles").update({ status: "archived" }).eq("id", data.id).select("id").single();
    if (archived.error) throw new Error(archived.error.message);
    // Soft-delete the auth identity, never the linked profile/player history.
    if (data.removeLogin) {
      const deleted = await supabaseAdmin.auth.admin.deleteUser(data.id, true);
      if (deleted.error) throw new Error(deleted.error.message);
    }
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "users.manage");
    await protectRemoval(context.supabase, context.userId, data.id);
    const dependencies = await context.supabase.rpc("user_account_dependencies", { _id: data.id });
    if (dependencies.error) throw new Error(dependencies.error.message);
    assertPermanentDeletion(dependencies.data as unknown as { table: string; count: number }[]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const deleted = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (deleted.error) throw new Error("Account could not be deleted. Archive it to preserve linked records.");
    return { ok: true };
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

    await protectRemoval(supabase, userId, data.id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const banned = await supabaseAdmin.auth.admin.updateUserById(data.id, { ban_duration: "876000h" });
    if (banned.error) throw new Error(banned.error.message);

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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const activated = await supabaseAdmin.auth.admin.updateUserById(data.id, { ban_duration: "none" });
    if (activated.error) throw new Error(activated.error.message);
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
