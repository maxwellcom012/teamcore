// Same-origin streaming proxy for match video files.
//
// Browser clip cutting reads the match video with fetch + Range requests. Most
// club video hosts serve MP4 files without CORS headers, so the media element
// can play them but fetch cannot read them ("Failed to fetch"). This route
// streams the bytes through our own origin instead.
//
// It is NOT an open proxy: the requested URL must already be registered as a
// video source of a match in this club's database, AND the caller must be an
// authenticated user authorized for that match — staff with a match-analysis
// or video-library permission, or a player who participated in the match
// (players may watch complete team video for their own matches; this is
// independent of individual-stat access).
//
// The session token travels ONLY in the Authorization header — never in the
// URL, where it would leak through logs, browser history and referrers.

import { createFileRoute } from "@tanstack/react-router";

const MAX_RANGE_BYTES = 8 * 1024 * 1024;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "range, authorization",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
  "access-control-expose-headers":
    "accept-ranges, content-length, content-range, content-type, etag, last-modified",
} as const;

const response = (body: BodyInit | null, init: ResponseInit): Response => {
  const headers = new Headers(init.headers);
  for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
  return new Response(body, { ...init, headers });
};

const isHttpUrl = (raw: string): boolean => {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};

/** Extracts the caller's Supabase access token from the Bearer header only. */
function callerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

/** Staff permissions that already authorize watching/cutting match video. */
const STAFF_VIDEO_PERMISSIONS = [
  "match_analysis.view",
  "match_analysis.manage",
  "match_analysis.review",
  "match_analysis.tag",
  "video_library.view",
  "video_library.download",
] as const;

/**
 * Verifies the caller is signed in and authorized for the match that owns
 * this video source: staff via any match-analysis/video-library permission,
 * or a player with a participation row in that match (any squad role —
 * starters, substitutes and unused players all retain match access, mirroring
 * the canonical players_view_own_matches policy). Runs with the privileged
 * client because anonymous callers hold no read policy on these tables.
 */
async function authorizeVideoAccess(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabaseAdmin: any,
  token: string,
  matchId: string,
): Promise<boolean> {
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData?.user) return false;
  const userId = userData.user.id as string;

  for (const key of STAFF_VIDEO_PERMISSIONS) {
    const { data: allowed, error } = await supabaseAdmin.rpc("has_permission", {
      _user_id: userId,
      _permission_key: key,
    });
    if (!error && allowed) return true;
  }

  // Canonical player match access: a non-deleted participation row whose
  // player links to this profile. No row cap — a valid membership must never
  // be excluded by pagination.
  const { data: part, error: partErr } = await supabaseAdmin
    .from("match_participations")
    .select("id, player:players!inner(profile_id, deleted_at)")
    .eq("match_id", matchId)
    .eq("player.profile_id", userId)
    .is("deleted_at", null)
    .is("player.deleted_at", null)
    .limit(1);
  if (partErr) return false;
  return (part ?? []).length > 0;
}

async function handle(request: Request, method: "GET" | "HEAD"): Promise<Response> {
  const src = new URL(request.url).searchParams.get("src");
  if (!src || !isHttpUrl(src)) return response("Bad request", { status: 400 });

  const token = callerToken(request);
  if (!token) return response("Sign in required", { status: 401 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("match_video_sources")
    .select("id,match_id")
    .eq("source_url", src)
    .limit(1);
  if (error) return response("Lookup failed", { status: 500 });
  if (!data || data.length === 0) return response("Unknown video source", { status: 403 });

  const allowed = await authorizeVideoAccess(supabaseAdmin, token, data[0].match_id as string);
  if (!allowed) return response("Not authorized for this video", { status: 403 });

  const range = request.headers.get("range");
  // Mediabunny deliberately asks for `bytes=<start>-` and aborts once it has
  // enough data. Forwarding that open-ended range makes the origin start a
  // transfer of hundreds of megabytes for a five-second clip, which is slow
  // and unreliable on mobile. Bound each upstream read; Mediabunny resumes at
  // the next byte automatically when it needs more data.
  const match = range?.match(/^bytes=(\d+)-(\d*)$/i);
  const upstreamRange = match
    ? `bytes=${match[1]}-${Math.min(
        match[2] ? Number(match[2]) : Number.POSITIVE_INFINITY,
        Number(match[1]) + MAX_RANGE_BYTES - 1,
      )}`
    : range;

  let upstream: Response;
  try {
    upstream = await fetch(src, {
      method,
      headers: upstreamRange ? { range: upstreamRange } : undefined,
      redirect: "follow",
      signal: request.signal,
    });
  } catch {
    return response("Video source unavailable", { status: 502 });
  }

  const headers = new Headers();
  for (const key of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "last-modified",
    "etag",
  ]) {
    const value = upstream.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (!headers.has("accept-ranges")) headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "private, max-age=3600");

  return response(method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export const Route = createFileRoute("/api/public/video-proxy")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request, "GET"),
      HEAD: ({ request }) => handle(request, "HEAD"),
      OPTIONS: () =>
        response(null, {
          status: 204,
          headers: corsHeaders,
        }),
    },
  },
});
