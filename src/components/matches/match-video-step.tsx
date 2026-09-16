// Match video attachment — used by the New match flow and the match page.
//
// One video per half. A local file's bytes cannot survive a reload, so we keep
// the row (file name + real duration) and register the object URL in the same
// session map the Tagging Workspace and clip player already read from. The
// measured video duration is what makes match length derivable, so it is
// always probed before saving.

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Film, Link2, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  deleteVideoSource,
  listVideoSources,
  upsertVideoSource,
} from "@/lib/match-video.functions";
import { updateMatchDraft } from "@/lib/matches.functions";
import { probeVideoUrl } from "@/lib/matches/video-probe";
import {
  defaultClockOffsetMs,
  formatVideoTime,
  type VideoSourceRow,
} from "@/lib/matches/video-sync";
import { deriveMatchLength } from "@/lib/matches/match-length";
import {
  sessionUrlKey,
  sessionVideoUrls,
} from "@/components/matches/tagging/video/video-session-urls";
import { qk } from "@/lib/query-keys";

const HALVES = [
  { period: "first_half" as const, label: "1st half" },
  { period: "second_half" as const, label: "2nd half" },
];

async function probeFileDurationMs(file: File): Promise<number | null> {
  if (typeof document === "undefined") return null;
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number | null>((resolve) => {
      const el = document.createElement("video");
      el.preload = "metadata";
      el.muted = true;
      const done = (ms: number | null) => {
        el.removeAttribute("src");
        resolve(ms);
      };
      const timer = window.setTimeout(() => done(null), 15_000);
      el.onloadedmetadata = () => {
        window.clearTimeout(timer);
        done(Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : null);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        done(null);
      };
      el.src = url;
    });
  } finally {
    // The object URL is kept alive for the session (see registerSessionUrl).
  }
}

export function MatchVideoStep({ matchId }: { matchId: string }) {
  const qc = useQueryClient();
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [busyPeriod, setBusyPeriod] = useState<string | null>(null);

  const sourcesQ = useQuery({
    queryKey: qk.matches.videoSources(matchId),
    queryFn: () => listVideoSources({ data: { matchId } }),
  });
  const sources = (sourcesQ.data ?? []) as VideoSourceRow[];

  const derived = useMemo(
    () =>
      deriveMatchLength({
        videoDurationsMs: HALVES.map(
          (h) => sources.find((s) => s.period === h.period)?.duration_ms ?? null,
        ),
      }),
    [sources],
  );

  const syncLength = useMutation({
    mutationFn: (minutes: number) =>
      updateMatchDraft({ data: { id: matchId, duration_minutes: minutes } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.matches.detail(matchId) }),
  });

  async function refresh(minutesSource?: number) {
    await qc.invalidateQueries({ queryKey: qk.matches.videoSources(matchId) });
    if (minutesSource) syncLength.mutate(minutesSource);
  }

  async function attachFile(period: string, file: File) {
    setBusyPeriod(period);
    try {
      const durationMs = await probeFileDurationMs(file);
      const url = URL.createObjectURL(file);
      sessionVideoUrls.set(sessionUrlKey(matchId, period), { url, fileName: file.name });
      await upsertVideoSource({
        data: {
          match_id: matchId,
          period: period as "first_half",
          kind: "local_file",
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type || null,
          duration_ms: durationMs,
          clock_offset_ms: defaultClockOffsetMs(period as "first_half"),
        },
      });
      const next = sources
        .filter((s) => s.period !== period)
        .map((s) => s.duration_ms)
        .concat(durationMs);
      await refresh(deriveMatchLength({ videoDurationsMs: next }).minutes);
      toast.success(`${file.name} attached`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyPeriod(null);
    }
  }

  async function attachUrl(period: string) {
    const raw = (urlDrafts[period] ?? "").trim();
    if (!raw) return;
    setBusyPeriod(period);
    try {
      const probe = await probeVideoUrl(raw);
      if (!probe.ok) throw new Error(probe.reason ?? "This video URL cannot be played.");
      const finalUrl = probe.url;
      await upsertVideoSource({
        data: {
          match_id: matchId,
          period: period as "first_half",
          kind: "url",
          source_url: finalUrl,
          duration_ms: probe.durationMs,
          clock_offset_ms: defaultClockOffsetMs(period as "first_half"),
        },
      });
      setUrlDrafts({ ...urlDrafts, [period]: "" });
      const next = sources
        .filter((s) => s.period !== period)
        .map((s) => s.duration_ms)
        .concat(probe.durationMs);
      await refresh(deriveMatchLength({ videoDurationsMs: next }).minutes);
      if (probe.warning) toast.warning(probe.warning);
      else toast.success("Video link attached");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyPeriod(null);
    }
  }

  async function remove(row: VideoSourceRow) {
    setBusyPeriod(row.period);
    try {
      await deleteVideoSource({ data: { id: row.id } });
      sessionVideoUrls.delete(sessionUrlKey(matchId, row.period));
      const next = sources.filter((s) => s.id !== row.id).map((s) => s.duration_ms);
      await refresh(deriveMatchLength({ videoDurationsMs: next }).minutes);
      toast.success("Video removed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyPeriod(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {HALVES.map((h) => {
          const row = sources.find((s) => s.period === h.period);
          const busy = busyPeriod === h.period;
          return (
            <div key={h.period} className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Film className="h-4 w-4 text-muted-foreground" />
                  {h.label}
                </div>
                {row ? (
                  <Badge variant="secondary">{formatVideoTime(row.duration_ms)}</Badge>
                ) : (
                  <Badge variant="outline">Not attached</Badge>
                )}
              </div>

              {row ? (
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate text-muted-foreground">
                    {row.kind === "url" ? row.source_url : row.file_name}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void remove(row)}
                    aria-label={`Remove ${h.label} video`}
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Video file</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="file"
                        accept="video/*"
                        disabled={busy}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void attachFile(h.period, f);
                          e.target.value = "";
                        }}
                      />
                      <Upload className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">or direct video link</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="https://…/first-half.mp4"
                        value={urlDrafts[h.period] ?? ""}
                        disabled={busy}
                        onChange={(e) =>
                          setUrlDrafts({ ...urlDrafts, [h.period]: e.target.value })
                        }
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || !(urlDrafts[h.period] ?? "").trim()}
                        onClick={() => void attachUrl(h.period)}
                      >
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Link2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">
        Match length: <span className="font-medium text-foreground">{derived.minutes} minutes</span>{" "}
        — {derived.label}. Video files stay on this computer, so they are re-picked each session;
        the length and every tagged moment are kept.
      </p>
    </div>
  );
}
