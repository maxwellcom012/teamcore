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

export type Season = {
  id: string;
  name: string;
  slug: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  status: string;
  notes: string | null;
};

export const listSeasons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Season[]> => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("seasons")
      .select("id,name,slug,start_date,end_date,is_current,status,notes")
      .is("deleted_at", null)
      .order("start_date", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as Season[];
  });

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const createSeason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      name: string;
      start_date: string;
      end_date: string;
      notes?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");
    const { error } = await supabase.from("seasons").insert({
      name: data.name,
      slug: slugify(data.name),
      start_date: data.start_date,
      end_date: data.end_date,
      notes: data.notes ?? null,
      status: "upcoming",
      is_current: false,
      created_by: userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateSeason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      name: string;
      start_date: string;
      end_date: string;
      notes?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");
    const { error } = await supabase
      .from("seasons")
      .update({
        name: data.name,
        slug: slugify(data.name),
        start_date: data.start_date,
        end_date: data.end_date,
        notes: data.notes ?? null,
        updated_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setCurrentSeason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");

    // Unset previous current
    const { error: e1 } = await supabase
      .from("seasons")
      .update({ is_current: false, updated_by: userId })
      .eq("is_current", true);
    if (e1) throw new Error(e1.message);

    const { error: e2 } = await supabase
      .from("seasons")
      .update({ is_current: true, status: "active", updated_by: userId })
      .eq("id", data.id);
    if (e2) throw new Error(e2.message);
    return { ok: true };
  });

export const archiveSeason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");
    const { error } = await supabase
      .from("seasons")
      .update({
        status: "archived",
        is_current: false,
        deleted_at: new Date().toISOString(),
        deleted_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
