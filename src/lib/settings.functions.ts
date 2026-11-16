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

/** Upsert by (category, key). Used for club logo path where the row may or may not exist. */
export const upsertSiteSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      category: "branding" | "club" | "notifications_behavior" | "security" | "system";
      key: string;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      value: any;
      description?: string;
    }) => input,
  )

  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "settings.manage");
    const { data: existing } = await supabase
      .from("site_settings")
      .select("id")
      .eq("category", data.category)
      .eq("key", data.key)
      .maybeSingle();
    if (existing?.id) {
      const { error } = await supabase
        .from("site_settings")
        .update({ value: data.value, updated_by: userId })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("site_settings").insert({
        category: data.category,
        key: data.key,
        value: data.value,
        description: data.description ?? null,
        is_secret: false,
        updated_by: userId,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/** Upload a logo file (base64) to club-assets bucket and store its storage path. */
export const uploadClubLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { filename: string; contentType: string; dataBase64: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "settings.manage");

    const bytes = Uint8Array.from(atob(data.dataBase64), (c) => c.charCodeAt(0));
    if (bytes.byteLength > 2 * 1024 * 1024) throw new Error("Logo must be under 2MB");
    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/.test(data.contentType))
      throw new Error("Unsupported image type");

    const ext = data.filename.split(".").pop()?.toLowerCase() || "png";
    const path = `logo/${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage.from("club-assets").upload(path, bytes, {
      contentType: data.contentType,
      upsert: true,
      cacheControl: "31536000",
    });
    if (upErr) throw new Error(upErr.message);

    // Store the storage path in club.logo_url (via upsert)
    const { data: existing } = await supabase
      .from("site_settings")
      .select("id,value")
      .eq("category", "club")
      .eq("key", "logo_url")
      .maybeSingle();
    if (existing?.id) {
      await supabase
        .from("site_settings")
        .update({ value: path, updated_by: userId })
        .eq("id", existing.id);
      // Best-effort: delete old file if it looks like a bucket path
      const prev = existing.value;
      if (typeof prev === "string" && prev.startsWith("logo/") && prev !== path) {
        await supabase.storage.from("club-assets").remove([prev]);
      }
    } else {
      await supabase.from("site_settings").insert({
        category: "club",
        key: "logo_url",
        value: path,
        description: "Club logo storage path",
        is_secret: false,
        updated_by: userId,
      });
    }
    return { ok: true, path };
  });

export const clearClubLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "settings.manage");
    const { data: existing } = await supabase
      .from("site_settings")
      .select("id,value")
      .eq("category", "club")
      .eq("key", "logo_url")
      .maybeSingle();
    if (existing?.id) {
      if (typeof existing.value === "string" && existing.value.startsWith("logo/")) {
        await supabase.storage.from("club-assets").remove([existing.value]);
      }
      await supabase
        .from("site_settings")
        .update({ value: null, updated_by: userId })
        .eq("id", existing.id);
    }
    return { ok: true };
  });

/** Return a signed URL for the current club logo path (if any). */
export const getClubLogoUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ url: string | null }> => {
    const { supabase } = context;
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("category", "club")
      .eq("key", "logo_url")
      .maybeSingle();
    const raw = data?.value;
    if (!raw || typeof raw !== "string") return { url: null };
    // Legacy: absolute URL stored directly
    if (/^https?:\/\//i.test(raw)) return { url: raw };
    const { data: signed } = await supabase.storage
      .from("club-assets")
      .createSignedUrl(raw, 60 * 60 * 24);
    return { url: signed?.signedUrl ?? null };
  });

export const MODULE_KEYS = [
  "attendance", "wellness", "corrective", "srpe", "training_load", "gps", "injuries",
  "ai_assistant", "player_state", "match_analysis", "time_breakdown", "telestration",
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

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
      module_key: ModuleKey;
      is_active: boolean;
    }) => {
      if (!(MODULE_KEYS as readonly string[]).includes(input.module_key)) throw new Error("Unknown module");
      return { module_key: input.module_key, is_active: !!input.is_active };
    },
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
