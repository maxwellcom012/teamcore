import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { crossRef, parsePhotoRef } from "@/lib/photo-ref";

async function syncMyPlayerPhoto(userId: string, ref: string | null) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("players").update({ photo_path: ref, updated_by: userId }).eq("profile_id", userId).is("deleted_at", null);
}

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
      // Best-effort cleanup of the just-uploaded object before rejecting.
      await supabase.storage
        .from("avatars")
        .remove([data.path])
        .catch(() => {});
      throw new Error("Invalid avatar path");
    }

    // Verify the newly uploaded file actually exists in storage before
    // committing the DB pointer. Prevents the DB from pointing at a
    // missing object if the client thought upload succeeded but it didn't.
    const { data: signedProbe, error: probeErr } = await supabase.storage
      .from("avatars")
      .createSignedUrl(data.path, 60);
    if (probeErr || !signedProbe?.signedUrl) {
      throw new Error("Uploaded avatar not found in storage");
    }

    // Fetch previous avatar so we can delete it after a successful update.
    const { data: prev } = await supabase
      .from("profiles")
      .select("avatar_url")
      .eq("id", userId)
      .maybeSingle();

    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: data.path })
      .eq("id", userId);
    if (error) {
      // Roll back the uploaded file so we don't accumulate orphans.
      await supabase.storage
        .from("avatars")
        .remove([data.path])
        .catch(() => {});
      throw new Error(error.message);
    }

    // Delete previous file (only if owned by this user and different path).
    if (
      prev?.avatar_url &&
      prev.avatar_url !== data.path &&
      prev.avatar_url.startsWith(`${userId}/`)
    ) {
      await supabase.storage
        .from("avatars")
        .remove([prev.avatar_url])
        .catch(() => {});
    }
    await syncMyPlayerPhoto(userId, crossRef("avatars", data.path));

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

    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
    if (error) throw new Error(error.message);
    await syncMyPlayerPhoto(userId, null);
    return { ok: true };
  });

export const getAvatarSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { path: string | null }) => input)
  .handler(async ({ data, context }) => {
    if (!data.path) return { url: null as string | null };
    const { supabase, userId } = context;
    const ref = parsePhotoRef(data.path, "avatars");
    if (ref.bucket === "player-photos") {
      // Staff-uploaded photo shown on the player's own account.
      const { data: me } = await supabase.from("profiles").select("avatar_url").eq("id", userId).maybeSingle();
      if (me?.avatar_url !== data.path) return { url: null };
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: signed } = await supabaseAdmin.storage.from("player-photos").createSignedUrl(ref.path, 60 * 60);
      return { url: signed?.signedUrl ?? null };
    }
    const { data: signed, error } = await supabase.storage
      .from("avatars")
      .createSignedUrl(ref.path, 60 * 60);
    if (error) return { url: null };
    return { url: signed?.signedUrl ?? null };
  });

// -------------------- Player self-service --------------------

export type MyPlayerRow = {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  preferred_foot: "left" | "right" | "both" | null;
  primary_position: string | null;
  secondary_position: string | null;
  jersey_number: number | null;
  status: string;
  joined_at: string | null;
};

export const getMyPlayer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyPlayerRow | null> => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("players")
      .select(
        "id,first_name,last_name,display_name,date_of_birth,nationality,height_cm,weight_kg,preferred_foot,primary_position,secondary_position,jersey_number,status,joined_at",
      )
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as MyPlayerRow | null) ?? null;
  });

/**
 * Player self-update: only personal attributes. Position, jersey number,
 * and status remain staff-managed via /players.
 */
export const updateMyPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      date_of_birth: string | null;
      nationality: string | null;
      height_cm: number | null;
      weight_kg: number | null;
      preferred_foot: "left" | "right" | "both" | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: player, error: findErr } = await supabaseAdmin
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (findErr) throw new Error(findErr.message);
    if (!player) throw new Error("No player profile linked to your account");

    const { error } = await supabaseAdmin
      .from("players")
      .update({
        date_of_birth: data.date_of_birth,
        nationality: data.nationality,
        height_cm: data.height_cm,
        weight_kg: data.weight_kg,
        preferred_foot: data.preferred_foot,
        updated_by: userId,
      })
      .eq("id", player.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -------------------- Password change (all account types) --------------------

/**
 * Lets any authenticated user change their own password after re-verifying
 * their current password. Verification uses an isolated publishable-key client
 * so the caller's active session is never disturbed.
 */
export const changeMyPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { currentPassword: string; newPassword: string }) => {
    if (typeof input?.currentPassword !== "string" || input.currentPassword.length < 1) {
      throw new Error("Current password is required");
    }
    if (typeof input?.newPassword !== "string" || input.newPassword.length < 8) {
      throw new Error("New password must be at least 8 characters");
    }
    if (input.newPassword.length > 128) {
      throw new Error("New password must be at most 128 characters");
    }
    if (input.newPassword === input.currentPassword) {
      throw new Error("New password must be different from the current password");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: userRes, error: userErr } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (userErr || !userRes?.user?.email) throw new Error("Unable to resolve your account email");
    const email = userRes.user.email;

    const SUPABASE_URL = process.env.SUPABASE_URL!;
    const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;
    const { createClient } = await import("@supabase/supabase-js");
    const isolated = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (
            SUPABASE_PUBLISHABLE_KEY.startsWith("sb_") &&
            h.get("Authorization") === `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
          ) {
            h.delete("Authorization");
          }
          h.set("apikey", SUPABASE_PUBLISHABLE_KEY);
          return fetch(input, { ...init, headers: h });
        },
      },
    });

    const { error: signInErr } = await isolated.auth.signInWithPassword({
      email,
      password: data.currentPassword,
    });
    if (signInErr) throw new Error("Current password is incorrect");

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: data.newPassword,
    });
    if (error) throw new Error(error.message);

    return { ok: true };
  });
