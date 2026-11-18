import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import { crossRef, parsePhotoRef } from "@/lib/photo-ref";

export type PlayerListItem = {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  display_name: string | null;
  jersey_number: number | null;
  primary_position: string | null;
  secondary_position: string | null;
  status: string;
  photo_path: string | null;
  season_id: string | null;
  season_name: string | null;
  profile: { id: string; email: string | null; avatar_url: string | null } | null;
  current_availability: string | null;
  open_injuries: number;
};

export const listPlayers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      q?: string;
      status?: string;
      position?: string;
      seasonId?: string;
      page?: number;
      pageSize?: number;
    }) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<{ rows: PlayerListItem[]; total: number }> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);

    const page = Math.max(1, data.page ?? 1);
    const pageSize = Math.min(100, Math.max(10, data.pageSize ?? 25));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let q = supabase
      .from("players")
      .select(
        "id,first_name,last_name,full_name,display_name,jersey_number,primary_position,secondary_position,status,photo_path,season_id,season:seasons(name),profile:profiles(id,email,avatar_url)",
        { count: "exact" },
      )
      .is("deleted_at", null)
      .order("last_name");

    if (data.status && data.status !== "all")
      q = q.eq("status", data.status as "active" | "injured" | "suspended" | "unavailable");
    if (data.position && data.position !== "all")
      q = q.eq("primary_position", data.position as "GK");
    if (data.seasonId && data.seasonId !== "all") q = q.eq("season_id", data.seasonId);
    if (data.q) {
      const like = `%${data.q}%`;
      q = q.or(`first_name.ilike.${like},last_name.ilike.${like},display_name.ilike.${like}`);
    }

    q = q.range(from, to);

    const { data: rows, error, count } = await q;
    if (error) throw new Error(error.message);

    const ids = (rows ?? []).map((r) => r.id as string);
    const [availRes, injRes] = await Promise.all([
      ids.length
        ? supabase
            .from("player_availability")
            .select("player_id,state,effective_to,effective_from")
            .in("player_id", ids)
            .is("deleted_at", null)
            .is("effective_to", null)
        : Promise.resolve({ data: [] as { player_id: string; state: string }[], error: null }),
      ids.length
        ? supabase
            .from("injuries")
            .select("player_id,status")
            .in("player_id", ids)
            .is("deleted_at", null)
            .in("status", ["active", "recovering"])
        : Promise.resolve({ data: [] as { player_id: string }[], error: null }),
    ]);

    const availMap = new Map<string, string>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (availRes.data ?? []).forEach((a: any) => availMap.set(a.player_id, a.state));
    const injMap = new Map<string, number>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (injRes.data ?? []).forEach((i: any) =>
      injMap.set(i.player_id, (injMap.get(i.player_id) ?? 0) + 1),
    );

    const out: PlayerListItem[] = (rows ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (r: any) => ({
        id: r.id,
        first_name: r.first_name,
        last_name: r.last_name,
        full_name: r.full_name,
        display_name: r.display_name,
        jersey_number: r.jersey_number,
        primary_position: r.primary_position,
        secondary_position: r.secondary_position,
        status: r.status,
        photo_path: r.photo_path,
        season_id: r.season_id,
        season_name: r.season?.name ?? null,
        profile: r.profile
          ? { id: r.profile.id, email: r.profile.email, avatar_url: r.profile.avatar_url }
          : null,
        current_availability: availMap.get(r.id) ?? null,
        open_injuries: injMap.get(r.id) ?? 0,
      }),
    );

    return { rows: out, total: count ?? out.length };
  });

export const getPlayer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);

    const { data: row, error } = await supabase
      .from("players")
      .select(
        "*,season:seasons(id,name,start_date,end_date),profile:profiles(id,email,full_name,display_name,avatar_url,phone,status)",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Player not found");

    const [{ data: currentAvailability }, { count: openInjuryCount }, { count: totalInjuryCount }] =
      await Promise.all([
        supabase.rpc("get_current_availability", { _player_id: data.id }),
        supabase
          .from("injuries")
          .select("id", { count: "exact", head: true })
          .eq("player_id", data.id)
          .is("deleted_at", null)
          .in("status", ["active", "recovering"]),
        supabase
          .from("injuries")
          .select("id", { count: "exact", head: true })
          .eq("player_id", data.id)
          .is("deleted_at", null),
      ]);

    return {
      ...row,
      current_availability: (currentAvailability as string | null) ?? null,
      open_injury_count: openInjuryCount ?? 0,
      total_injury_count: totalInjuryCount ?? 0,
    };
  });

// Users eligible to be linked as a player.
// Profiles tied to an ACTIVE player row are excluded. Profiles whose only player
// row is soft-deleted stay selectable — createPlayer restores that row.
export type LinkableProfile = {
  id: string;
  email: string | null;
  full_name: string | null;
  display_name: string | null;
  has_archived_player: boolean;
};

export const listLinkableProfiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LinkableProfile[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");

    const { data: existing } = await supabase.from("players").select("profile_id,deleted_at");
    const takenActive = new Set<string>();
    const archived = new Set<string>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (existing ?? []).forEach((r: any) => {
      if (!r.profile_id) return;
      if (r.deleted_at) archived.add(r.profile_id);
      else takenActive.add(r.profile_id);
    });

    const { data, error } = await supabase
      .from("profiles")
      .select("id,email,full_name,display_name")
      .eq("status", "active")
      .order("full_name");
    if (error) throw new Error(error.message);
    return (
      (data ?? [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((p: any) => !takenActive.has(p.id))
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((p: any) => ({
          id: p.id,
          email: p.email ?? null,
          full_name: p.full_name ?? null,
          display_name: p.display_name ?? null,
          has_archived_player: archived.has(p.id),
        }))
    );
  });

export type DeletedPlayerItem = {
  id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  deleted_at: string | null;
  profile: { id: string; email: string | null; full_name: string | null } | null;
};

export const listDeletedPlayers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DeletedPlayerItem[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");

    const { data, error } = await supabase
      .from("players")
      .select(
        "id,full_name,jersey_number,primary_position,deleted_at,profile:profiles(id,email,full_name)",
      )
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false });
    if (error) throw new Error(error.message);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data ?? []).map((r: any) => ({
      id: r.id,
      full_name: r.full_name,
      jersey_number: r.jersey_number,
      primary_position: r.primary_position,
      deleted_at: r.deleted_at,
      profile: r.profile ?? null,
    }));
  });



type PlayerInput = {
  profile_id: string;
  season_id: string | null;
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
  status: "active" | "injured" | "suspended" | "unavailable";
  joined_at: string | null;
  notes: string | null;
};

export const createPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: PlayerInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");

    // profile_id is globally unique on players (including soft-deleted rows),
    // so reuse an existing row instead of inserting a duplicate.
    const { data: existing } = await supabase
      .from("players")
      .select("id,deleted_at")
      .eq("profile_id", data.profile_id)
      .maybeSingle();

    if (existing) {
      if (!existing.deleted_at) {
        throw new Error("This user account is already linked to an existing player.");
      }
      const { error: restoreError } = await supabase
        .from("players")
        .update({
          ...data,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          primary_position: data.primary_position as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          secondary_position: data.secondary_position as any,
          deleted_at: null,
          updated_by: userId,
        })
        .eq("id", existing.id);
      if (restoreError) throw new Error(restoreError.message);
      return { id: existing.id as string };
    }

    const { data: row, error } = await supabase
      .from("players")
      .insert({
        ...data,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        primary_position: data.primary_position as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        secondary_position: data.secondary_position as any,
        created_by: userId,
        updated_by: userId,
      })
      .select("id")
      .single();
    if (error) {
      if (error.message.includes("players_profile_id_key")) {
        throw new Error("This user account is already linked to an existing player.");
      }
      throw new Error(error.message);
    }
    return { id: row.id as string };
  });

export const updatePlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: PlayerInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");
    const { id, ...patch } = data;
    const { error } = await supabase
      .from("players")
      .update({
        ...patch,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        primary_position: patch.primary_position as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        secondary_position: patch.secondary_position as any,
        updated_by: userId,
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const archivePlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");
    const { error } = await supabase
      .from("players")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: userId,
        updated_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const restorePlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");
    const { error } = await supabase
      .from("players")
      .update({ deleted_at: null, deleted_by: null, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getPlayerPhotoSignedUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { path: string | null }) => input)
  .handler(async ({ data, context }) => {
    if (!data.path) return { url: null as string | null };
    const { supabase } = context;
    const ref = parsePhotoRef(data.path, "player-photos");
    if (ref.bucket === "avatars") {
      // Player-uploaded photo: only sign it if the caller can see a player row pointing at it.
      const { data: row } = await supabase.from("players").select("id").eq("photo_path", data.path).limit(1).maybeSingle();
      if (!row) return { url: null };
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: signed } = await supabaseAdmin.storage.from("avatars").createSignedUrl(ref.path, 60 * 60);
      return { url: signed?.signedUrl ?? null };
    }
    const { data: signed, error } = await supabase.storage
      .from("player-photos")
      .createSignedUrl(ref.path, 60 * 60);
    if (error) throw new Error(error.message);
    return { url: signed?.signedUrl ?? null };
  });

export const setPlayerPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; path: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");
    const { error } = await supabase
      .from("players")
      .update({ photo_path: data.path, updated_by: userId })
      .eq("id", data.playerId);
    if (error) throw new Error(error.message);
    await syncLinkedAvatar(data.playerId, crossRef("player-photos", data.path));
    return { ok: true };
  });

export const clearPlayerPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "players.manage");

    // Look up existing path so we can remove the underlying object.
    const { data: player } = await supabase
      .from("players")
      .select("photo_path")
      .eq("id", data.playerId)
      .maybeSingle();

    if (player?.photo_path) {
      const ref = parsePhotoRef(player.photo_path, "player-photos");
      if (ref.bucket === "player-photos") await supabase.storage.from("player-photos").remove([ref.path]);
    }
    await syncLinkedAvatar(data.playerId, null);
    const { error } = await supabase
      .from("players")
      .update({ photo_path: null, updated_by: userId })
      .eq("id", data.playerId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Mirror the player's photo onto the linked account so it is one photo everywhere. */
async function syncLinkedAvatar(playerId: string, avatar: string | null) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p } = await supabaseAdmin.from("players").select("profile_id").eq("id", playerId).maybeSingle();
  if (!p?.profile_id) return;
  await supabaseAdmin.from("profiles").update({ avatar_url: avatar }).eq("id", p.profile_id);
}
