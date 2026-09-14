// Same-origin streaming proxy for match video files.
//
// Browser clip cutting reads the match video with fetch + Range requests. Most
// club video hosts serve MP4 files without CORS headers, so the media element
// can play them but fetch cannot read them ("Failed to fetch"). This route
// streams the bytes through our own origin instead.
//
// It is NOT an open proxy: the requested URL must already be registered as a
// video source of a match in this club's database.

import { createFileRoute } from "@tanstack/react-router";

const MAX_RANGE_BYTES = 8 * 1024 * 1024;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "range",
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

async function handle(request: Request, method: "GET" | "HEAD"): Promise<Response> {
  const src = new URL(request.url).searchParams.get("src");
  if (!src || !isHttpUrl(src)) return response("Bad request", { status: 400 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("match_video_sources")
    .select("id")
    .eq("source_url", src)
    .limit(1);
  if (error) return response("Lookup failed", { status: 500 });
  if (!data || data.length === 0) return response("Unknown video source", { status: 403 });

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
