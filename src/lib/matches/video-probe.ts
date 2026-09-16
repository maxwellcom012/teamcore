// Browser-side check that a video URL can actually be loaded by the media
// element before we persist it as a source for a half. Prevents "attached but
// unplayable" URLs (HTML pages, YouTube watch links, 404s, wrong codecs).

import { isSafeVideoUrl } from "./video-sync";

export interface VideoProbeResult {
  ok: boolean;
  durationMs: number | null;
  reason: string | null;
  /** The URL that should actually be stored (http is upgraded to https on secure pages). */
  url: string;
  /** Set when the link is accepted but metadata could not be read in time. */
  warning: string | null;
}

/**
 * A page served over https cannot load an http media URL (mixed content is
 * blocked silently by the browser), so store the https form instead.
 */
export function normalizeVideoUrl(raw: string): string {
  const url = raw.trim();
  if (typeof window === "undefined") return url;
  if (window.location.protocol === "https:" && url.toLowerCase().startsWith("http://")) {
    return `https://${url.slice("http://".length)}`;
  }
  return url;
}

/** Known provider page URLs that are NOT direct media files. */
export function isProviderPageUrl(raw: string): boolean {
  try {
    const host = new URL(raw.trim()).hostname.replace(/^www\./, "").toLowerCase();
    return [
      "youtube.com",
      "m.youtube.com",
      "youtu.be",
      "vimeo.com",
      "player.vimeo.com",
      "hudl.com",
    ].some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export async function probeVideoUrl(raw: string, timeoutMs = 12_000): Promise<VideoProbeResult> {
  const url = raw.trim();
  if (!isSafeVideoUrl(url)) {
    return { ok: false, durationMs: null, reason: "Enter a valid http(s) video URL." };
  }
  if (isProviderPageUrl(url)) {
    return {
      ok: false,
      durationMs: null,
      reason:
        "This is a hosting page, not a direct video file. Use a direct MP4 URL — YouTube/Vimeo playback is not supported yet.",
    };
  }
  if (typeof document === "undefined") return { ok: true, durationMs: null, reason: null };

  return new Promise<VideoProbeResult>((resolve) => {
    const el = document.createElement("video");
    el.preload = "metadata";
    el.muted = true;
    let settled = false;
    const done = (r: VideoProbeResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      el.removeAttribute("src");
      el.load();
      resolve(r);
    };
    const timer = window.setTimeout(
      () =>
        done({
          ok: false,
          durationMs: null,
          reason: "The video did not start loading in time — check the URL or CORS settings.",
        }),
      timeoutMs,
    );
    el.onloadedmetadata = () =>
      done({
        ok: true,
        durationMs: Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : null,
        reason: null,
      });
    el.onerror = () =>
      done({
        ok: false,
        durationMs: null,
        reason: "The browser could not play this URL. A direct MP4 (H.264) link is required.",
      });
    el.src = url;
  });
}
