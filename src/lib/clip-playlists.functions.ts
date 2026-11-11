// Video Library — cross-match clip playlists (server side).
//
// A playlist is an ordered list of tagged moments. Moments may come from
// different matches, different players, team situations or whole sequences.
// Nothing about video timing lives here: every item points at a tagged event,
// and playback/export always goes through the one existing clip resolver.
//
// Visibility: a playlist belongs to the analyst who created it. Turning on
// "share with staff" makes it readable by other staff accounts (never by
// players — a player only ever sees their own playlists and their own events).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasStaffVideoAccess, requirePlayerMatchAccess } from "@/lib/player-match-access";

const PLAYLIST_SELECT = "id, name, description, is_shared, created_by, created_at, updated_at";

const ITEM_SELECT =
  "id, playlist_id, order_index, kind, match_id, event_id, sequence_id, label, in_offset_ms, out_offset_ms";

const EVENT_SELECT =
  "id, match_id, event_type, outcome, minute, second, period, side, player_id, related_player_id, possession_id, x_start, y_start, x_end, y_end, clock_ms, video_source_id, video_start_ms, video_end_ms";

const SOURCE_SELECT =
  "id, match_id, period, kind, source_url, file_name, mime_type, duration_ms, clock_offset_ms, label";

/** Video source row shape returned to the client (serializable, no unknowns). */
export interface ClipVideoSource {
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
}

const itemInput = z.object({
  kind: z.enum(["event", "sequence"]).default("event"),
  match_id: z.string().uuid(),
  event_id: z.string().uuid().nullable().optional(),
  sequence_id: z.string().uuid().nullable().optional(),
  label: z.string().trim().max(200).nullable().optional(),
  /** Whole-sequence window (absolute video ms). Never alters tagged timing. */
  in_offset_ms: z.number().int().min(0).nullable().optional(),
  out_offset_ms: z.number().int().min(0).nullable().optional(),
});

export const listPlaylists = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: lists, error } = await context.supabase
      .from("clip_playlists")
      .select(PLAYLIST_SELECT)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (lists ?? []).map((l) => l.id);
    if (ids.length === 0) return [];
    const { data: items, error: itemsError } = await context.supabase
      .from("clip_playlist_items")
      .select("id, playlist_id, match_id, event_id")
      .in("playlist_id", ids);
    if (itemsError) throw new Error(itemsError.message);
    const counts = new Map<string, { items: number; matches: Set<string> }>();
    for (const it of items ?? []) {
      const bucket = counts.get(it.playlist_id) ?? { items: 0, matches: new Set<string>() };
      bucket.items += 1;
      if (it.match_id) bucket.matches.add(it.match_id);
      counts.set(it.playlist_id, bucket);
    }
    return (lists ?? []).map((l) => ({
      ...l,
      owned: l.created_by === context.userId,
      item_count: counts.get(l.id)?.items ?? 0,
      match_count: counts.get(l.id)?.matches.size ?? 0,
    }));
  });

export const createPlaylist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(1).max(80),
        description: z.string().trim().max(400).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("clip_playlists")
      .insert({
        name: data.name,
        description: data.description ?? null,
        created_by: context.userId,
      })
      .select(PLAYLIST_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updatePlaylist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        name: z.string().trim().min(1).max(80).optional(),
        description: z.string().trim().max(400).nullable().optional(),
        is_shared: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const patch: { name?: string; description?: string | null; is_shared?: boolean } = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.description !== undefined) patch.description = data.description;
    if (data.is_shared !== undefined) patch.is_shared = data.is_shared;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await context.supabase
      .from("clip_playlists")
      .update(patch)
      .eq("id", data.id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePlaylist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("clip_playlists")
      .delete()
      .eq("id", data.id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Appends moments, skipping references the playlist already holds. */
export const addPlaylistItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        playlist_id: z.string().uuid(),
        items: z.array(itemInput).min(1).max(400),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: owned, error: ownError } = await context.supabase
      .from("clip_playlists")
      .select("id")
      .eq("id", data.playlist_id)
      .eq("created_by", context.userId)
      .maybeSingle();
    if (ownError) throw new Error(ownError.message);
    if (!owned) throw new Error("This playlist cannot be changed by you");

    const { data: existing, error: exError } = await context.supabase
      .from("clip_playlist_items")
      .select("kind, event_id, sequence_id, order_index, in_offset_ms, out_offset_ms")
      .eq("playlist_id", data.playlist_id);
    if (exError) throw new Error(exError.message);
    // A single action and the full sequence that starts with it are different
    // moments; duplicates are the same reference with the same window.
    const keyOf = (i: {
      kind: string;
      event_id?: string | null;
      sequence_id?: string | null;
      in_offset_ms?: number | null;
      out_offset_ms?: number | null;
    }) =>
      i.kind === "sequence"
        ? `s:${i.sequence_id ?? ""}:${i.event_id ?? ""}:${i.in_offset_ms ?? ""}:${i.out_offset_ms ?? ""}`
        : `e:${i.event_id ?? ""}`;
    const have = new Set((existing ?? []).map(keyOf));
    let next = (existing ?? []).reduce((m, i) => Math.max(m, i.order_index + 1), 0);

    const rows = data.items
      .filter((i) => (i.kind === "sequence" ? i.sequence_id || i.event_id : i.event_id))
      .filter((i) => {
        const k = keyOf(i);
        if (have.has(k)) return false;
        have.add(k);
        return true;
      })
      .map((i) => ({
        playlist_id: data.playlist_id,
        kind: i.kind,
        match_id: i.match_id,
        event_id: i.event_id ?? null,
        sequence_id: i.sequence_id ?? null,
        label: i.label ?? null,
        in_offset_ms: i.kind === "sequence" ? (i.in_offset_ms ?? null) : null,
        out_offset_ms: i.kind === "sequence" ? (i.out_offset_ms ?? null) : null,
        order_index: next++,
      }));
    if (rows.length === 0) return { added: 0 };

    const { error } = await context.supabase.from("clip_playlist_items").insert(rows);
    if (error) throw new Error(error.message);
    await context.supabase
      .from("clip_playlists")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.playlist_id);
    return { added: rows.length };
  });

export const removePlaylistItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(400) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("clip_playlist_items")
      .delete()
      .in("id", data.ids);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Playlist-only trim. `in_offset_ms` / `out_offset_ms` hold the absolute video
 * start/end (ms) chosen in the Video Library. Null = use tagging timing + roll.
 * Tagged events are never touched.
 */
export const setPlaylistItemTrim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        start_ms: z.number().int().min(0).nullable(),
        end_ms: z.number().int().min(0).nullable(),
      })
      .refine((v) => v.start_ms == null || v.end_ms == null || v.end_ms > v.start_ms, {
        message: "End must be after start",
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("clip_playlist_items")
      .update({ in_offset_ms: data.start_ms, out_offset_ms: data.end_ms })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Persists a new order; the client sends the full ordered id list. */
export const reorderPlaylistItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        playlist_id: z.string().uuid(),
        ids: z.array(z.string().uuid()).min(1).max(400),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    for (const [index, id] of data.ids.entries()) {
      const { error } = await context.supabase
        .from("clip_playlist_items")
        .update({ order_index: index })
        .eq("id", id)
        .eq("playlist_id", data.playlist_id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/**
 * Everything the library needs to play or export one playlist: the ordered
 * items, their tagged events, readable match identities, player names and the
 * video source rows for the matches involved.
 */
export const getPlaylistClips = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: playlist, error } = await context.supabase
      .from("clip_playlists")
      .select(PLAYLIST_SELECT)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!playlist) throw new Error("Playlist not found");
    const staff = await hasStaffVideoAccess(context.supabase, context.userId);

    const { data: items, error: itemsError } = await context.supabase
      .from("clip_playlist_items")
      .select(ITEM_SELECT)
      .eq("playlist_id", data.id)
      .order("order_index", { ascending: true });
    if (itemsError) throw new Error(itemsError.message);

    const eventIds = [...new Set((items ?? []).map((i) => i.event_id).filter(Boolean))] as string[];
    const matchIds = [...new Set((items ?? []).map((i) => i.match_id).filter(Boolean))] as string[];

    let events = eventIds.length
      ? ((await context.supabase.from("match_events").select(EVENT_SELECT).in("id", eventIds))
          .data ?? [])
      : [];

    const matches = matchIds.length
      ? ((
          await context.supabase
            .from("matches")
            .select("id, opponent_name, kickoff_at, competition_name, score_own, score_opponent")
            .in("id", matchIds)
        ).data ?? [])
      : [];

    // Video source rows are staff-readable only. Players still need to watch
    // their own moments, so the rows are read with elevated access but ONLY for
    // matches the caller could already read through their own permissions.
    const readableMatchIds = matches.map((m) => m.id);
    if (!staff) {
      for (const matchId of readableMatchIds)
        await requirePlayerMatchAccess(context.supabase, context.userId, matchId);
      // Assigned team clips retain their actual timing and full media, never
      // the actor, outcome, coordinates or teammate contribution data.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: cues, error: cueError } = await supabaseAdmin
        .from("match_events")
        .select("id,match_id,event_type,period,video_source_id,video_start_ms,video_end_ms")
        .in("id", eventIds)
        .in("match_id", readableMatchIds)
        .is("deleted_at", null);
      if (cueError) throw new Error(cueError.message);
      events = (cues ?? []).map((e) => ({
        ...e,
        outcome: "neutral",
        minute: 0,
        second: 0,
        side: "own" as const,
        player_id: null,
        related_player_id: null,
        possession_id: null,
        x_start: null,
        y_start: null,
        x_end: null,
        y_end: null,
        clock_ms: null,
      }));
    }
    let sources: ClipVideoSource[] = [];
    if (readableMatchIds.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      sources =
        ((
          await supabaseAdmin
            .from("match_video_sources")
            .select(SOURCE_SELECT)
            .in("match_id", readableMatchIds)
        ).data as ClipVideoSource[] | null) ?? [];
    }

    const playerIds = [
      ...new Set(
        events.flatMap((e) => [e.player_id, e.related_player_id]).filter(Boolean) as string[],
      ),
    ];
    const players = playerIds.length
      ? ((
          await context.supabase
            .from("players")
            .select("id, full_name, jersey_number")
            .in("id", playerIds)
        ).data ?? [])
      : [];

    return {
      playlist: { ...playlist, owned: playlist.created_by === context.userId },
      items: staff
        ? (items ?? [])
        : (items ?? [])
            .filter((i) => i.match_id != null && readableMatchIds.includes(i.match_id))
            .map((i) => ({ ...i, label: null })),
      events,
      matches,
      sources,
      players,
    };
  });

// -- Player assignments ---------------------------------------------------

/** Players a playlist was assigned to, plus the roster to pick from. */
export const listPlaylistRecipients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ playlist_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("clip_playlist_recipients")
      .select("id, playlist_id, player_id, note, created_at")
      .eq("playlist_id", data.playlist_id);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/**
 * Replaces the assignment list for one playlist. Only the owner can assign,
 * and only while the club settings still allow players to use the library.
 * Each newly assigned player gets an in-app notification when that is enabled.
 */
export const setPlaylistRecipients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        playlist_id: z.string().uuid(),
        player_ids: z.array(z.string().uuid()).max(80),
        note: z.string().trim().max(300).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: playlist, error: ownError } = await context.supabase
      .from("clip_playlists")
      .select("id, name")
      .eq("id", data.playlist_id)
      .eq("created_by", context.userId)
      .maybeSingle();
    if (ownError) throw new Error(ownError.message);
    if (!playlist) throw new Error("This playlist cannot be assigned by you");

    const { data: settings } = await context.supabase
      .from("video_library_settings")
      .select("players_enabled, notify_on_assign")
      .limit(1)
      .maybeSingle();
    if (settings && !settings.players_enabled && data.player_ids.length > 0) {
      throw new Error("Player access to the video library is currently turned off");
    }

    const { data: existing, error: exError } = await context.supabase
      .from("clip_playlist_recipients")
      .select("id, player_id")
      .eq("playlist_id", data.playlist_id);
    if (exError) throw new Error(exError.message);

    const keep = new Set(data.player_ids);
    const have = new Set((existing ?? []).map((r) => r.player_id));
    const removeIds = (existing ?? []).filter((r) => !keep.has(r.player_id)).map((r) => r.id);
    const addIds = data.player_ids.filter((id) => !have.has(id));

    if (removeIds.length > 0) {
      const { error } = await context.supabase
        .from("clip_playlist_recipients")
        .delete()
        .in("id", removeIds);
      if (error) throw new Error(error.message);
    }
    if (addIds.length > 0) {
      const { error } = await context.supabase.from("clip_playlist_recipients").insert(
        addIds.map((player_id) => ({
          playlist_id: data.playlist_id,
          player_id,
          assigned_by: context.userId,
          note: data.note ?? null,
        })),
      );
      if (error) throw new Error(error.message);
    }

    // Notifications are written with elevated access because an analyst may
    // assign video without holding the notification-manager permission.
    let notified = 0;
    if (addIds.length > 0 && (settings?.notify_on_assign ?? true)) {
      const { data: players } = await context.supabase
        .from("players")
        .select("id, profile_id")
        .in("id", addIds);
      const recipients = (players ?? [])
        .map((p) => p.profile_id)
        .filter((id): id is string => !!id);
      if (recipients.length > 0) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("notifications").insert(
          recipients.map((recipient_user_id) => ({
            recipient_user_id,
            type: "custom" as const,
            channel: "inapp" as const,
            status: "sent" as const,
            sent_at: new Date().toISOString(),
            title: "New video playlist for you",
            message: data.note?.trim()
              ? `${playlist.name} — ${data.note.trim()}`
              : `${playlist.name} is ready to watch in your video library.`,
            related_type: "clip_playlist",
            related_id: data.playlist_id,
          })),
        );
        if (!error) notified = recipients.length;
      }
    }

    return {
      assigned: data.player_ids.length,
      added: addIds.length,
      removed: removeIds.length,
      notified,
    };
  });

// -- Download history -----------------------------------------------------

export const listClipExports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("clip_exports")
      .select(
        "id, playlist_id, name, clip_count, ok_count, failed_count, ready_count, size_bytes, status, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const recordClipExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        playlist_id: z.string().uuid().nullable().optional(),
        name: z.string().trim().min(1).max(160),
        clip_count: z.number().int().min(0).max(1000),
        ok_count: z.number().int().min(0).max(1000),
        failed_count: z.number().int().min(0).max(1000),
        ready_count: z.number().int().min(0).max(1000).optional(),
        size_bytes: z.number().int().min(0).nullable().optional(),
        status: z.enum(["preparing", "completed", "partial", "failed", "cancelled"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("clip_exports")
      .insert({
        playlist_id: data.playlist_id ?? null,
        name: data.name,
        clip_count: data.clip_count,
        ok_count: data.ok_count,
        failed_count: data.failed_count,
        ready_count: data.ready_count ?? 0,
        size_bytes: data.size_bytes ?? null,
        status: data.status,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

/** Progress and final state of a prepared folder, written by the export queue. */
export const updateClipExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["preparing", "completed", "partial", "failed", "cancelled"]).optional(),
        ready_count: z.number().int().min(0).max(1000).optional(),
        ok_count: z.number().int().min(0).max(1000).optional(),
        failed_count: z.number().int().min(0).max(1000).optional(),
        size_bytes: z.number().int().min(0).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await context.supabase
      .from("clip_exports")
      .update(patch)
      .eq("id", id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Clears selected rows from the Downloads tab. */
export const deleteClipExports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(200) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("clip_exports")
      .delete()
      .in("id", data.ids)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteClipExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("clip_exports")
      .delete()
      .eq("id", data.id)
      .eq("created_by", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
