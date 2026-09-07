// Competitions — reusable competition records owned by a season.
//
// A competition is created once (name, type, description, default match
// length) and then picked from a dropdown when a match is created, so team
// statistics never split one league across two spellings. Competitions that
// already carry matches can only be archived, never deleted, so historical
// matches keep their competition.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";

export const COMPETITION_TYPES = [
  "league",
  "cup",
  "friendly",
  "tournament",
  "training_match",
] as const;

export type CompetitionType = (typeof COMPETITION_TYPES)[number];

export type Competition = {
  id: string;
  season_id: string;
  name: string;
  slug: string;
  type: CompetitionType;
  description: string | null;
  default_duration_minutes: number;
  archived_at: string | null;
  match_count?: number;
};

const SELECT =
  "id,season_id,name,slug,type,description,default_duration_minutes,archived_at,created_at";

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const baseSchema = z.object({
  season_id: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  type: z.enum(COMPETITION_TYPES),
  description: z.string().trim().max(2000).nullable().optional(),
  default_duration_minutes: z.number().int().min(20).max(200).default(90),
});

export const listCompetitions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { seasonId?: string; includeArchived?: boolean } | undefined) =>
    z
      .object({
        seasonId: z.string().uuid().optional(),
        includeArchived: z.boolean().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<Competition[]> => {
    const { supabase } = context;
    let q = supabase.from("competitions").select(SELECT).is("deleted_at", null);
    if (data.seasonId) q = q.eq("season_id", data.seasonId);
    if (!data.includeArchived) q = q.is("archived_at", null);
    const { data: rows, error } = await q.order("name", { ascending: true });
    if (error) throw new Error(error.message);

    const list = (rows ?? []) as Competition[];
    if (!list.length) return list;

    // Match counts — used to block deletion of a competition already in use.
    const { data: matchRows, error: mErr } = await supabase
      .from("matches")
      .select("competition_id")
      .is("deleted_at", null)
      .in(
        "competition_id",
        list.map((c) => c.id),
      );
    if (mErr) throw new Error(mErr.message);
    const counts = new Map<string, number>();
    for (const r of (matchRows ?? []) as Array<{ competition_id: string | null }>) {
      if (!r.competition_id) continue;
      counts.set(r.competition_id, (counts.get(r.competition_id) ?? 0) + 1);
    }
    return list.map((c) => ({ ...c, match_count: counts.get(c.id) ?? 0 }));
  });

export const createCompetition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => baseSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");
    const { data: row, error } = await supabase
      .from("competitions")
      .insert({
        season_id: data.season_id,
        name: data.name,
        slug: slugify(data.name),
        type: data.type,
        description: data.description ?? null,
        default_duration_minutes: data.default_duration_minutes,
        created_by: userId,
      })
      .select("id")
      .maybeSingle();
    if (error) {
      throw new Error(
        error.code === "23505" || /duplicate key/i.test(error.message)
          ? "A competition with this name already exists in this season."
          : error.message,
      );
    }
    return { id: row!.id as string };
  });

export const updateCompetition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    baseSchema.partial().extend({ id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");
    const { id, ...rest } = data;
    const patch: Record<string, unknown> = { ...rest, updated_by: userId };
    if (rest.name) patch.slug = slugify(rest.name);
    const { error } = await supabase
      .from("competitions")
      .update(patch as never)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setCompetitionArchived = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), archived: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");
    const { error } = await supabase
      .from("competitions")
      .update({
        archived_at: data.archived ? new Date().toISOString() : null,
        updated_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Soft-delete. Refused when matches already reference the competition —
 * archive it instead so historical matches keep their competition.
 */
export const deleteCompetition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "seasons.manage");

    const { count, error: cErr } = await supabase
      .from("matches")
      .select("id", { count: "exact", head: true })
      .eq("competition_id", data.id)
      .is("deleted_at", null);
    if (cErr) throw new Error(cErr.message);
    if ((count ?? 0) > 0) {
      throw new Error(
        `This competition is used by ${count} match${count === 1 ? "" : "es"}. Archive it instead of deleting.`,
      );
    }

    const { error } = await supabase
      .from("competitions")
      .update({ deleted_at: new Date().toISOString(), deleted_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
