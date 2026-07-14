import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import type { Database } from "@/integrations/supabase/types";

/**
 * Announcements module.
 *
 * NOTE ON PERMISSIONS:
 * The permission catalog seed reserves `notifications.manage` for
 * "templates, schedules and announcements". No dedicated `announcements.*`
 * permissions exist and this phase forbids adding new permissions, so we
 * gate reads on `notifications.view`/`notifications.manage` and writes on
 * `notifications.manage`.
 */
const READ_PERMS = ["notifications.view", "notifications.manage"];
const MANAGE_PERM = "notifications.manage";

export type AnnouncementAudience = Database["public"]["Enums"]["announcement_audience"];
export type AnnouncementStatus = "draft" | "published" | "archived";

export type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  audience_roles: string[];
  is_pinned: boolean;
  published_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  deleted_at: string | null;
  status: AnnouncementStatus;
  author_name: string | null;
};

export type AnnouncementInput = {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  audience_roles: string[];
  is_pinned: boolean;
  publish: boolean; // convenience: draft vs. published
  published_at: string | null;
  expires_at: string | null;
};

function deriveStatus(row: {
  deleted_at: string | null;
  published_at: string | null;
}): AnnouncementStatus {
  if (row.deleted_at) return "archived";
  if (row.published_at) return "published";
  return "draft";
}

/* -------------------- List -------------------- */

export const listAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { search?: string; status?: AnnouncementStatus; audience?: AnnouncementAudience } | undefined) =>
      input ?? {},
  )
  .handler(async ({ data, context }): Promise<AnnouncementRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);

    let q = supabase
      .from("announcements")
      .select(
        "id,title,body,audience,audience_roles,is_pinned,published_at,expires_at,created_at,updated_at,created_by,updated_by,deleted_at",
      );

    if (data.status === "archived") {
      q = q.not("deleted_at", "is", null);
    } else {
      q = q.is("deleted_at", null);
      if (data.status === "published") q = q.not("published_at", "is", null);
      if (data.status === "draft") q = q.is("published_at", null);
    }
    if (data.audience) q = q.eq("audience", data.audience);
    if (data.search) {
      const term = `%${data.search}%`;
      q = q.or(`title.ilike.${term},body.ilike.${term}`);
    }

    q = q
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });

    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);

    const authorIds = Array.from(
      new Set((rows ?? []).map((r) => r.created_by as string | null).filter((v): v is string => !!v)),
    );
    const nameById = new Map<string, string>();
    if (authorIds.length) {
      const { data: profs, error: pErr } = await supabase
        .from("profiles")
        .select("id,full_name,display_name,email")
        .in("id", authorIds);
      if (pErr) throw new Error(pErr.message);
      for (const p of profs ?? []) {
        nameById.set(
          p.id as string,
          (p.full_name as string | null) ??
            (p.display_name as string | null) ??
            (p.email as string | null) ??
            "Unknown",
        );
      }
    }

    return (rows ?? []).map((r) => ({
      id: r.id as string,
      title: r.title as string,
      body: r.body as string,
      audience: r.audience as AnnouncementAudience,
      audience_roles: (r.audience_roles as string[] | null) ?? [],
      is_pinned: !!r.is_pinned,
      published_at: (r.published_at as string | null) ?? null,
      expires_at: (r.expires_at as string | null) ?? null,
      created_at: r.created_at as string,
      updated_at: r.updated_at as string,
      created_by: (r.created_by as string | null) ?? null,
      updated_by: (r.updated_by as string | null) ?? null,
      deleted_at: (r.deleted_at as string | null) ?? null,
      status: deriveStatus({
        deleted_at: (r.deleted_at as string | null) ?? null,
        published_at: (r.published_at as string | null) ?? null,
      }),
      author_name: r.created_by ? (nameById.get(r.created_by as string) ?? null) : null,
    }));
  });

/* -------------------- Get one -------------------- */

export const getAnnouncement = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<AnnouncementRow> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    const { data: row, error } = await supabase
      .from("announcements")
      .select(
        "id,title,body,audience,audience_roles,is_pinned,published_at,expires_at,created_at,updated_at,created_by,updated_by,deleted_at",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Announcement not found");

    let authorName: string | null = null;
    if (row.created_by) {
      const { data: prof, error: pErr } = await supabase
        .from("profiles")
        .select("full_name,display_name,email")
        .eq("id", row.created_by)
        .maybeSingle();
      if (pErr) throw new Error(pErr.message);
      authorName =
        (prof?.full_name as string | null) ??
        (prof?.display_name as string | null) ??
        (prof?.email as string | null) ??
        null;
    }

    return {
      id: row.id as string,
      title: row.title as string,
      body: row.body as string,
      audience: row.audience as AnnouncementAudience,
      audience_roles: (row.audience_roles as string[] | null) ?? [],
      is_pinned: !!row.is_pinned,
      published_at: (row.published_at as string | null) ?? null,
      expires_at: (row.expires_at as string | null) ?? null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      created_by: (row.created_by as string | null) ?? null,
      updated_by: (row.updated_by as string | null) ?? null,
      deleted_at: (row.deleted_at as string | null) ?? null,
      status: deriveStatus({
        deleted_at: (row.deleted_at as string | null) ?? null,
        published_at: (row.published_at as string | null) ?? null,
      }),
      author_name: authorName,
    };
  });

/* -------------------- Create / Update / Archive -------------------- */

export const createAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AnnouncementInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, MANAGE_PERM);

    const publishedAt = data.publish
      ? (data.published_at ?? new Date().toISOString())
      : null;

    const { data: row, error } = await supabase
      .from("announcements")
      .insert({
        title: data.title,
        body: data.body,
        audience: data.audience,
        audience_roles: data.audience_roles,
        is_pinned: data.is_pinned,
        published_at: publishedAt,
        expires_at: data.expires_at,
        created_by: userId,
        updated_by: userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const id = row.id as string;

    if (publishedAt) {
      // Best-effort push fan-out (never blocks the response)
      void (async () => {
        try {
          const { notifyUserIds } = await import("@/lib/push-triggers.server");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const targets = await resolveAnnouncementAudienceUserIds(
            supabaseAdmin,
            data.audience,
            data.audience_roles,
          );
          if (targets.length === 0) return;
          const preview = data.body.replace(/\s+/g, " ").trim().slice(0, 140);
          await notifyUserIds(targets, {
            title: data.title,
            body: preview || "New announcement",
            url: `/announcements/${id}`,
            tag: `announcement-${id}`,
          });
        } catch (err) {
          console.warn("[announcements] push fan-out failed", (err as Error).message);
        }
      })();
    }
    return { id };
  });

async function resolveAnnouncementAudienceUserIds(
  admin: Awaited<
    ReturnType<typeof import("@/integrations/supabase/client.server").getSupabaseAdmin extends never
      ? never
      : never>
  > extends never
    ? never
    : never,
  audience: AnnouncementAudience,
  roles: string[],
): Promise<string[]>;
async function resolveAnnouncementAudienceUserIds(
  admin: unknown,
  audience: AnnouncementAudience,
  roles: string[],
): Promise<string[]> {
  const a = admin as {
    from: (t: string) => {
      select: (c: string) => {
        in?: (col: string, vals: string[]) => Promise<{ data: unknown }>;
        not?: (col: string, op: string, val: unknown) => { data: Promise<unknown> } | unknown;
      };
    };
  };
  const client = admin as import("@supabase/supabase-js").SupabaseClient;
  if (audience === "players") {
    const { data } = await client
      .from("players")
      .select("profile_id")
      .is("deleted_at", null)
      .not("profile_id", "is", null);
    return ((data ?? []) as Array<{ profile_id: string | null }>)
      .map((r) => r.profile_id)
      .filter((v): v is string => !!v);
  }
  if (audience === "staff") {
    const { data: playerIds } = await client
      .from("players")
      .select("profile_id")
      .not("profile_id", "is", null);
    const excluded = new Set(
      ((playerIds ?? []) as Array<{ profile_id: string }>).map((r) => r.profile_id),
    );
    const { data: profs } = await client.from("profiles").select("id");
    return ((profs ?? []) as Array<{ id: string }>)
      .map((r) => r.id)
      .filter((id) => !excluded.has(id));
  }
  if (audience === "role" && roles.length > 0) {
    const { data: roleRows } = await client
      .from("roles")
      .select("id,key")
      .in("key", roles);
    const roleIds = ((roleRows ?? []) as Array<{ id: string }>).map((r) => r.id);
    if (roleIds.length === 0) return [];
    const { data: urRows } = await client
      .from("user_roles")
      .select("user_id")
      .in("role_id", roleIds);
    return Array.from(
      new Set(
        ((urRows ?? []) as Array<{ user_id: string }>).map((r) => r.user_id).filter(Boolean),
      ),
    );
  }
  // audience === "all" (or fallback)
  const { data: profs } = await client.from("profiles").select("id");
  return ((profs ?? []) as Array<{ id: string }>).map((r) => r.id);
  void a;
}

export const updateAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AnnouncementInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, MANAGE_PERM);
    const { id, publish, published_at, ...rest } = data;

    const patch: Database["public"]["Tables"]["announcements"]["Update"] = {
      title: rest.title,
      body: rest.body,
      audience: rest.audience,
      audience_roles: rest.audience_roles,
      is_pinned: rest.is_pinned,
      expires_at: rest.expires_at,
      updated_by: userId,
      published_at: publish ? (published_at ?? new Date().toISOString()) : null,
    };

    const { error } = await supabase.from("announcements").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const archiveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, MANAGE_PERM);
    const { error } = await supabase
      .from("announcements")
      .update({ deleted_at: new Date().toISOString(), deleted_by: userId, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
