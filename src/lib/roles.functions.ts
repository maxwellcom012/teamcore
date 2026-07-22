import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requirePermission(supabase: any, userId: string, key: string) {
  const { data, error } = await supabase.rpc("has_permission", {
    _user_id: userId,
    _permission_key: key,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Forbidden: missing permission "${key}"`);
}

export const listRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("roles")
      .select("id,key,name,description,is_system")
      .order("is_system", { ascending: false })
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listPermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("permissions")
      .select("id,key,name,description,module")
      .order("module")
      .order("key");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getRolePermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roleId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("role_permissions")
      .select("permission_id")
      .eq("role_id", data.roleId);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r) => r.permission_id as string);
  });

export const toggleRolePermission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { roleId: string; permissionId: string; enabled: boolean }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");

    const { data: role } = await supabase
      .from("roles")
      .select("key")
      .eq("id", data.roleId)
      .maybeSingle();
    if (role?.key === "admin") throw new Error("The Administrator role cannot be modified.");

    if (data.enabled) {
      const { error } = await supabase
        .from("role_permissions")
        .insert({ role_id: data.roleId, permission_id: data.permissionId });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from("role_permissions")
        .delete()
        .eq("role_id", data.roleId)
        .eq("permission_id", data.permissionId);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const setRoleModuleAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { roleId: string; permissionIds: string[]; enabledIds: string[] }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");

    const { data: role } = await supabase
      .from("roles")
      .select("key")
      .eq("id", data.roleId)
      .maybeSingle();
    if (role?.key === "admin") throw new Error("The Administrator role cannot be modified.");

    const toRemove = data.permissionIds.filter((id) => !data.enabledIds.includes(id));
    if (toRemove.length) {
      const { error } = await supabase
        .from("role_permissions")
        .delete()
        .eq("role_id", data.roleId)
        .in("permission_id", toRemove);
      if (error) throw new Error(error.message);
    }
    if (data.enabledIds.length) {
      const rows = data.enabledIds.map((pid) => ({ role_id: data.roleId, permission_id: pid }));
      const { error } = await supabase
        .from("role_permissions")
        .upsert(rows, { onConflict: "role_id,permission_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const createRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { key: string; name: string; description?: string | null }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");
    const { error } = await supabase.from("roles").insert({
      key: data.key,
      name: data.name,
      description: data.description ?? null,
      is_system: false,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { id: string; name: string; description?: string | null }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");

    const { data: role } = await supabase
      .from("roles")
      .select("is_system")
      .eq("id", data.id)
      .maybeSingle();
    if (role?.is_system) throw new Error("System roles cannot be modified.");

    const { error } = await supabase
      .from("roles")
      .update({ name: data.name, description: data.description ?? null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "roles.manage");

    const { data: role } = await supabase
      .from("roles")
      .select("is_system")
      .eq("id", data.id)
      .maybeSingle();
    if (role?.is_system) throw new Error("System roles cannot be deleted.");

    const { error } = await supabase.from("roles").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
