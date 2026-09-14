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
  if (!src || !isHttpUrl(src)) return new Response("Bad request", { status: 400 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("match_video_sources")
    .select("id")
    .eq("source_url", src)
    .limit(1);
  if (error) return new Response("Lookup failed", { status: 500 });
  if (!data || data.length === 0) return new Response("Unknown video source", { status: 403 });

  const range = request.headers.get("range");
  const upstream = await fetch(src, {
    method,
    headers: range ? { range } : undefined,
    redirect: "follow",
  });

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
  headers.set("access-control-allow-origin", "*");
  headers.set("cache-control", "private, max-age=3600");

  return new Response(method === "HEAD" ? null : upstream.body, {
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
        new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "range",
            "access-control-allow-methods": "GET, HEAD, OPTIONS",
          },
        }),
    },
  },
});
