// Video Library — browser-side clip cutting and ZIP packaging.
//
// The app's server runtime has no video tooling and local match files only ever
// exist inside the analyst's browser, so cutting happens here: each clip is
// trimmed straight out of the match video (stream copy when the codecs allow
// it) and the results are packed into one ZIP.
//
// The clip window is NEVER invented: it is the padded window produced by the
// one existing resolver (`video-clip.ts`), i.e. the timing recorded during
// tagging plus the analyst's pre/post-roll.

import {
  buildClipManifest,
  clipFileName,
  folderName,
  uniqueFileName,
  type ClipExportRow,
} from "./clip-export";

export interface ClipCutRequest extends ClipExportRow {
  /** Playable media URL for the match half (http(s) or session object URL). */
  url: string;
  playStartMs: number;
  playEndMs: number;
}

export interface ClipCutResult extends ClipExportRow {
  fileName: string;
  bytes: number;
}

export interface ExportProgress {
  index: number;
  total: number;
  /** 0..1 within the current clip. */
  clipProgress: number;
  fileName: string;
  phase: "cutting" | "packing" | "done";
}

/**
 * Club video hosts usually serve MP4 files without CORS headers: the media
 * element can play them, but fetch (which the cutter needs) is blocked. Remote
 * files are therefore read through our own streaming route; blob/object URLs
 * from local files are already same-origin.
 */
export function readableClipUrl(url: string): string {
  if (/^https?:/i.test(url)) {
    // The proxy verifies the caller's session (Authorization header) before
    // streaming. The token is NEVER placed in the URL, where it would leak
    // through logs, browser history and referrers.
    return `/api/public/video-proxy?src=${encodeURIComponent(url)}`;
  }
  return url;
}

/**
 * fetch wrapper that attaches the current session as an Authorization header
 * on requests to our own video proxy. Mediabunny's UrlSource accepts a custom
 * fetch implementation, which is how the header reaches range requests that a
 * plain <video> element could not annotate.
 */
function authorizedProxyFetch(accessToken: string | null): typeof fetch {
  return (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (accessToken && url.startsWith("/api/public/video-proxy")) {
      const headers = new Headers(init?.headers);
      headers.set("authorization", `Bearer ${accessToken}`);
      return fetch(input, { ...init, headers });
    }
    return fetch(input, init);
  };
}

const CLIP_TIMEOUT_MS = 90_000;

const timeoutError = (): Error =>
  new Error("Video download timed out. Check the connection and try this clip again.");

/** Cuts one clip out of a match video. Exported for the resumable export queue. */
export async function cutClip(req: ClipCutRequest, onProgress: (p: number) => void): Promise<Uint8Array> {
  const { Input, Output, Conversion, UrlSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } =
    await import("mediabunny");

  // The streaming proxy requires an authenticated session; attach the current
  // one as an Authorization header so authorized staff (and players, for
  // their own matches) can read.
  const { supabase } = await import("@/integrations/supabase/client");
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token ?? null;

  const input = new Input({
    formats: ALL_FORMATS,
    source: new UrlSource(readableClipUrl(req.url), {
      fetchFn: authorizedProxyFetch(accessToken),
      // A failed range must fail this clip instead of retrying forever.
      getRetryDelay: (attempt) => (attempt < 3 ? 1 : null),
      // One sequential reader avoids duplicate large transfers on mobile.
      parallelism: 1,
      maxCacheSize: 32 * 1024 * 1024,
    }),
  });

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  let conversion: Awaited<ReturnType<typeof Conversion.init>> | null = null;
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    if (conversion) void conversion.cancel();
    else void input.dispose();
  }, CLIP_TIMEOUT_MS);
  try {
    conversion = await Conversion.init({
      input,
      output,
      trim: {
        start: Math.max(0, req.playStartMs / 1000),
        end: Math.max(req.playStartMs / 1000 + 0.2, req.playEndMs / 1000),
      },
    });
    conversion.onProgress = (p) => onProgress(p);
    if (!conversion.isValid) throw new Error("This video format cannot be cut in the browser");
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error("The cut produced no data");
    return new Uint8Array(buffer);
  } catch (error) {
    if (timedOut) throw timeoutError();
    throw error;
  } finally {
    window.clearTimeout(timer);
    try {
      await input.dispose();
    } catch {
      /* nothing to release */
    }
  }
}

export interface ExportOutcome {
  blob: Blob;
  fileName: string;
  rows: ClipExportRow[];
  okCount: number;
  failedCount: number;
  sizeBytes: number;
}

/**
 * Cuts every requested clip, then zips them together with a clip list.
 * A clip that cannot be read is reported and skipped — the ZIP still completes.
 */
export async function exportClipsAsZip({
  playlistName,
  clips,
  skipped = [],
  onProgress,
}: {
  playlistName: string;
  clips: readonly ClipCutRequest[];
  /** Moments that have no usable video, reported honestly inside the ZIP. */
  skipped?: readonly ClipExportRow[];
  onProgress?: (p: ExportProgress) => void;
}): Promise<ExportOutcome> {
  const folder = folderName(playlistName);
  const taken = new Set<string>();
  const files: Record<string, Uint8Array> = {};
  const rows: ClipExportRow[] = [];
  const results: ClipCutResult[] = [];

  for (const [index, clip] of clips.entries()) {
    const name = uniqueFileName(taken, clipFileName(clip));
    onProgress?.({ index, total: clips.length, clipProgress: 0, fileName: name, phase: "cutting" });
    try {
      const bytes = await cutClip(clip, (p) =>
        onProgress?.({
          index,
          total: clips.length,
          clipProgress: p,
          fileName: name,
          phase: "cutting",
        }),
      );
      files[`${folder}/${name}`] = bytes;
      results.push({ ...clip, fileName: name, bytes: bytes.byteLength, status: "ready" });
      rows.push({ ...clip, status: "ready" });
    } catch (err) {
      rows.push({
        ...clip,
        status: "failed",
        reason: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  for (const s of skipped) rows.push({ ...s, status: "skipped" });
  rows.sort((a, b) => a.order - b.order);

  onProgress?.({
    index: clips.length,
    total: clips.length,
    clipProgress: 1,
    fileName: "clips.txt",
    phase: "packing",
  });

  files[`${folder}/clips.txt`] = new TextEncoder().encode(buildClipManifest(playlistName, rows));

  const { zip } = await import("fflate");
  const zipped = await new Promise<Uint8Array>((resolve, reject) => {
    // Video is already compressed: level 0 (store) keeps packing fast.
    zip(files, { level: 0 }, (err, data) => (err ? reject(err) : resolve(data)));
  });

  const sizeBytes = results.reduce((sum, r) => sum + r.bytes, 0);
  onProgress?.({
    index: clips.length,
    total: clips.length,
    clipProgress: 1,
    fileName: `${folder}.zip`,
    phase: "done",
  });

  return {
    blob: new Blob([zipped as unknown as BlobPart], { type: "application/zip" }),
    fileName: `${folder}.zip`,
    rows,
    okCount: results.length,
    failedCount: rows.filter((r) => r.status === "failed").length,
    sizeBytes,
  };
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
