import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      full_name?: string | null;
      display_name?: string | null;
      phone?: string | null;
      locale?: string | null;
      timezone?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: data.full_name ?? null,
        display_name: data.display_name ?? null,
        phone: data.phone ?? null,
        locale: data.locale ?? null,
        timezone: data.timezone ?? null,
      })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setMyAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { path: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // enforce path prefix belongs to this user
    if (!data.path.startsWith(`${userId}/`)) {
      throw new Error("Invalid avatar path");
    }
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: data.path })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true, path: data.path };
  });

export const clearMyAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    // Try to fetch previous path and remove object
    const { data: prev } = await supabase
      .from("profiles")
      .select("avatar_url")
      .eq("id", userId)
      .maybeSingle();

    if (prev?.avatar_url && prev.avatar_url.startsWith(`${userId}/`)) {
      await supabase.storage.from("avatars").remove([prev.avatar_url]);
    }

    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: null })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getAvatarSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { path: string | null }) => input)
  .handler(async ({ data, context }) => {
    if (!data.path) return { url: null as string | null };
    const { supabase } = context;
    const { data: signed, error } = await supabase.storage
      .from("avatars")
      .createSignedUrl(data.path, 60 * 60);
    if (error) return { url: null };
    return { url: signed?.signedUrl ?? null };
  });
