// Telestration Studio — server side.
//
// Two things are stored here: drawings saved against a tagged moment
// (match_annotations) and ordered tactical meeting decks (tactical_decks and
// tactical_deck_slides). Nothing here creates or edits tagged events: a drawing
// is a drawing, and a deck only points at moments that were already tagged.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { shapesSchema } from "@/lib/telestration/shapes";

const ANNOTATION_SELECT =
  "id, match_id, event_id, period, video_time_ms, shapes, note, freeze_ms, created_by, created_at, updated_at";

const DECK_SELECT = "id, title, description, is_shared, created_by, created_at, updated_at";

const SLIDE_SELECT =
  "id, deck_id, order_index, match_id, event_id, annotation_id, title, note, freeze_ms";

const periodSchema = z.enum(["first_half", "second_half", "extra_time_first", "extra_time_second"]);

export const listAnnotations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        match_id: z.string().uuid(),
        event_id: z.string().uuid().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("match_annotations")
      .select(ANNOTATION_SELECT)
      .eq("match_id", data.match_id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (data.event_id) query = query.eq("event_id", data.event_id);
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const saveAnnotation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().nullable().optional(),
        match_id: z.string().uuid(),
        event_id: z.string().uuid().nullable().optional(),
        period: periodSchema.default("first_half"),
        video_time_ms: z.number().int().min(0).max(24 * 60 * 60 * 1000),
        shapes: shapesSchema,
        note: z.string().trim().max(600).nullable().optional(),
        freeze_ms: z.number().int().min(0).max(15000).default(3000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const payload = {
      match_id: data.match_id,
      event_id: data.event_id ?? null,
      period: data.period,
      video_time_ms: data.video_time_ms,
      shapes: data.shapes,
      note: data.note ?? null,
      freeze_ms: data.freeze_ms,
    };
    if (data.id) {
      const { data: row, error } = await context.supabase
        .from("match_annotations")
        .update(payload)
        .eq("id", data.id)
        .eq("created_by", context.userId)
        .select(ANNOTATION_SELECT)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!row) throw new Error("This drawing can only be changed by the analyst who made it");
      return row;
    }
    const { data: row, error } = await context.supabase
      .from("match_annotations")
      .insert({ ...payload, created_by: context.userId })
      .select(ANNOTATION_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

/** Soft delete — the drawing stays recoverable, like every other record. */
export const deleteAnnotation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("match_annotations")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -- Tactical meeting decks ------------------------------------------------

export const listDecks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: decks, error } = await context.supabase
      .from("tactical_decks")
      .select(DECK_SELECT)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (decks ?? []).map((d) => d.id);
    let counts = new Map<string, number>();
    if (ids.length > 0) {
      const { data: slides, error: slideError } = await context.supabase
        .from("tactical_deck_slides")
        .select("id, deck_id")
        .in("deck_id", ids);
      if (slideError) throw new Error(slideError.message);
      counts = (slides ?? []).reduce((map, s) => {
        map.set(s.deck_id, (map.get(s.deck_id) ?? 0) + 1);
        return map;
      }, new Map<string, number>());
    }
    return (decks ?? []).map((d) => ({
      ...d,
      owned: d.created_by === context.userId,
      slide_count: counts.get(d.id) ?? 0,
    }));
  });

export const createDeck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(400).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("tactical_decks")
      .insert({
        title: data.title,
        description: data.description ?? null,
        created_by: context.userId,
      })
      .select(DECK_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateDeck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        title: z.string().trim().min(1).max(120).optional(),
        description: z.string().trim().max(400).nullable().optional(),
        is_shared: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await context.supabase
      .from("tactical_decks")
      .update(patch)
      .eq("id", id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteDeck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("tactical_decks")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addDeckSlides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        deck_id: z.string().uuid(),
        slides: z
          .array(
            z.object({
              match_id: z.string().uuid(),
              event_id: z.string().uuid().nullable().optional(),
              annotation_id: z.string().uuid().nullable().optional(),
              title: z.string().trim().max(160).nullable().optional(),
              note: z.string().trim().max(600).nullable().optional(),
              freeze_ms: z.number().int().min(0).max(15000).optional(),
            }),
          )
          .min(1)
          .max(100),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: existing, error: exError } = await context.supabase
      .from("tactical_deck_slides")
      .select("id, order_index")
      .eq("deck_id", data.deck_id);
    if (exError) throw new Error(exError.message);
    let next = (existing ?? []).reduce((m, s) => Math.max(m, s.order_index + 1), 0);
    const rows = data.slides.map((s) => ({
      deck_id: data.deck_id,
      match_id: s.match_id,
      event_id: s.event_id ?? null,
      annotation_id: s.annotation_id ?? null,
      title: s.title ?? null,
      note: s.note ?? null,
      freeze_ms: s.freeze_ms ?? 3000,
      order_index: next++,
    }));
    const { error } = await context.supabase.from("tactical_deck_slides").insert(rows);
    if (error) throw new Error(error.message);
    await context.supabase
      .from("tactical_decks")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.deck_id);
    return { added: rows.length };
  });

export const removeDeckSlide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("tactical_deck_slides")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reorderDeckSlides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ deck_id: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(100) })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    for (const [index, id] of data.ids.entries()) {
      const { error } = await context.supabase
        .from("tactical_deck_slides")
        .update({ order_index: index })
        .eq("id", id)
        .eq("deck_id", data.deck_id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/**
 * Everything one meeting needs: the deck, its ordered slides with their saved
 * drawings, the tagged events behind them and the video sources of the matches
 * involved. Playback itself always goes through the existing clip resolver.
 */
export const getDeck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: deck, error } = await context.supabase
      .from("tactical_decks")
      .select(DECK_SELECT)
      .eq("id", data.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!deck) return null;

    const { data: slides, error: slideError } = await context.supabase
      .from("tactical_deck_slides")
      .select(SLIDE_SELECT)
      .eq("deck_id", data.id)
      .order("order_index", { ascending: true });
    if (slideError) throw new Error(slideError.message);

    const annotationIds = [
      ...new Set((slides ?? []).map((s) => s.annotation_id).filter(Boolean)),
    ] as string[];
    const eventIds = [...new Set((slides ?? []).map((s) => s.event_id).filter(Boolean))] as string[];
    const matchIds = [...new Set((slides ?? []).map((s) => s.match_id).filter(Boolean))] as string[];

    const annotations = annotationIds.length
      ? ((
          await context.supabase
            .from("match_annotations")
            .select(ANNOTATION_SELECT)
            .in("id", annotationIds)
            .is("deleted_at", null)
        ).data ?? [])
      : [];

    const events = eventIds.length
      ? ((
          await context.supabase
            .from("match_events")
            .select(
              "id, match_id, event_type, outcome, minute, second, period, side, player_id, related_player_id, x_start, y_start, x_end, y_end, video_source_id, video_start_ms, video_end_ms",
            )
            .in("id", eventIds)
        ).data ?? [])
      : [];

    const matches = matchIds.length
      ? ((
          await context.supabase
            .from("matches")
            .select("id, opponent_name, kickoff_at, competition_name, score_own, score_opponent")
            .in("id", matchIds)
        ).data ?? [])
      : [];

    type VideoSourceSummary = {
      id: string;
      match_id: string;
      period: string;
      kind: string;
      source_url: string | null;
      file_name: string | null;
      mime_type: string | null;
      duration_ms: number | null;
      clock_offset_ms: number | null;
      label: string | null;
    };
    let sources: VideoSourceSummary[] = [];
    if (matches.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      sources =
        ((
          await supabaseAdmin
            .from("match_video_sources")
            .select(
              "id, match_id, period, kind, source_url, file_name, mime_type, duration_ms, clock_offset_ms, label",
            )
            .in(
              "match_id",
              matches.map((m) => m.id),
            )
        ).data as VideoSourceSummary[] | null) ?? [];
    }

    return {
      deck: { ...deck, owned: deck.created_by === context.userId },
      slides: slides ?? [],
      annotations,
      events,
      matches,
      sources,
    };
  });
