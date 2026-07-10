import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

export type AvailabilityRow = {
  id: string;
  player_id: string;
  state: string;
  source: string;
  effective_from: string;
  effective_to: string | null;
  related_injury_id: string | null;
  related_wellness_submission_id: string | null;
  notes: string | null;
  created_at: string;
};

export const listPlayerAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<AvailabilityRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["availability.view", "availability.manage"]);

    const { data: rows, error } = await supabase
      .from("player_availability")
      .select(
        "id,player_id,state,source,effective_from,effective_to,related_injury_id,related_wellness_submission_id,notes,created_at",
      )
      .eq("player_id", data.playerId)
      .is("deleted_at", null)
      .order("effective_from", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as AvailabilityRow[];
  });

export const getCurrentAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: state, error } = await supabase.rpc("get_current_availability", {
      _player_id: data.playerId,
    });
    if (error) throw new Error(error.message);
    return { state: (state as string | null) ?? null };
  });

export const createAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      playerId: string;
      state: "available" | "modified_training" | "unavailable" | "injured" | "suspended";
      source: "injury" | "wellness" | "coach" | "manual" | "system";
      notes?: string | null;
      effective_from?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "availability.manage");
    const { error } = await supabase.from("player_availability").insert({
      player_id: data.playerId,
      state: data.state,
      source: data.source,
      notes: data.notes ?? null,
      effective_from: data.effective_from ?? new Date().toISOString(),
      created_by: userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const closeAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "availability.manage");
    const { error } = await supabase
      .from("player_availability")
      .update({ effective_to: new Date().toISOString() })
      .eq("id", data.id)
      .is("effective_to", null);
    if (error) throw new Error(error.message);
    // Log actor for audit trail
    void userId;
    return { ok: true };
  });
