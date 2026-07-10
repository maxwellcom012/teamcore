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

export type SiteSetting = {
  id: string;
  category: string;
  key: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any;
  description: string | null;
};

export const getSiteSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SiteSetting[]> => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("site_settings")
      .select("id,category,key,value,description")
      .eq("is_secret", false)
      .order("category")
      .order("key");
    if (error) throw new Error(error.message);
    return (data ?? []) as SiteSetting[];
  });

export const updateSiteSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  .inputValidator((input: { id: string; value: any }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "settings.manage");
    const { error } = await supabase
      .from("site_settings")
      .update({ value: data.value, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type ModuleSetting = {
  module_key: string;
  display_name: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
  sort_order: number;
  updated_at: string;
};

export const listModuleSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ModuleSetting[]> => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("module_settings")
      .select("module_key,display_name,description,icon,is_active,sort_order,updated_at")
      .order("sort_order");
    if (error) throw new Error(error.message);
    return (data ?? []) as ModuleSetting[];
  });

export const toggleModule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      module_key: "attendance" | "corrective" | "gps" | "srpe" | "training_load" | "wellness";
      is_active: boolean;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "settings.manage");
    const { error } = await supabase
      .from("module_settings")
      .update({ is_active: data.is_active, updated_by: userId })
      .eq("module_key", data.module_key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
