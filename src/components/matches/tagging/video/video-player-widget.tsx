// Video Player widget for the Tagging Workspace.
// Lives in the widget grid (id "video"), so it can be moved, resized, hidden
// and restored like every other widget.
//
// The media element is the authoritative match clock while a video is attached:
// there is no "sync clock to video" action, because the workspace clock is a
// read-only mirror of this player.

import { useRef, useState } from "react";
import {
  AlertTriangle,
  FileVideo,
  Link2,
  Maximize2,
  Pause,
  Play,
  Rewind,
  FastForward,
  Settings,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatVideoTime } from "@/lib/matches/video-sync";
import { SEEK_STEP_MS, formatTaggingTime, videoMsToElapsedMs } from "@/lib/matches/tagging-time";
import type { MatchPeriod } from "@/lib/matches/clock";
import type { VideoStoreApi } from "./use-video-store";

const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st Half",
  second_half: "2nd Half",
  extra_time_first: "ET 1st",
  extra_time_second: "ET 2nd",
};

export function VideoPlayerWidget({
  video,
  readOnly = false,
}: {
  video: VideoStoreApi;
  readOnly?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [urlDraft, setUrlDraft] = useState("");
  const [reattachUrl, setReattachUrl] = useState("");
  const settingsPick = useRef<HTMLInputElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsUrl, setSettingsUrl] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const { playback, source, playbackUrl, needsReattach, supported, period } = video;

  const label = PERIOD_LABEL[period] ?? period;
  const workspaceMs = videoMsToElapsedMs(
    playback.currentMs,
    video.clockOffsetMs,
    period as MatchPeriod,
  );

  function pickFile() {
    fileInput.current?.click();
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3">
      <input
        ref={fileInput}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (source && source.kind === "local_file" && needsReattach) video.reattachFile(file);
          else void video.attachFile(file);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{label} video</Badge>
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {playbackUrl
            ? `Video ${formatVideoTime(playback.currentMs)} = Match ${formatTaggingTime(workspaceMs, period as MatchPeriod)}`
            : `Video 00:00 = Match ${formatTaggingTime(0, period as MatchPeriod)}`}
        </span>
        {source?.kind === "url" && (
          <Badge variant="outline" className="gap-1">
            <Link2 className="h-3 w-3" /> URL
          </Badge>
        )}
        {source?.kind === "local_file" && (
          <Badge variant="outline" className="max-w-[180px] gap-1 truncate">
            <FileVideo className="h-3 w-3" />
            <span className="truncate">{source.file_name}</span>
          </Badge>
        )}
      </div>

      {!supported ? (
        <div className="rounded border border-dashed p-3 text-xs text-muted-foreground">
          Video is attached per half. Switch the match clock to a half (1st, 2nd or extra time) to
          load its video.
        </div>
      ) : !source ? (
        <div className="space-y-2 rounded border border-dashed p-3">
          <div className="text-xs text-muted-foreground">
            Load the <strong>{label}</strong> video. Each file must contain this half only. Local
            MP4 files and direct MP4 URLs are supported.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={pickFile} disabled={readOnly || video.busy}>
              <FileVideo className="mr-1 h-3.5 w-3.5" /> Choose file
            </Button>
            <Input
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://…/second-half.mp4"
              className="h-8 w-full min-w-0 sm:w-[220px]"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={readOnly || video.busy || !urlDraft.trim()}
              onClick={() => {
                void video.attachUrl(urlDraft).then(() => setUrlDraft(""));
              }}
            >
              <Link2 className="mr-1 h-3.5 w-3.5" /> Use URL
            </Button>
          </div>
        </div>
      ) : null}

      {source && needsReattach && (
        <div className="space-y-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>
              <strong>Video source needs to be attached again.</strong> Browsers cannot keep local
              files across reloads
              {source.file_name ? ` (previous file: ${source.file_name})` : ""}. Existing event
              timestamps are preserved — attach the same half again to restore clip playback.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={pickFile} disabled={readOnly}>
              <FileVideo className="mr-1 h-3.5 w-3.5" /> Choose video from computer
            </Button>
            <Input
              value={reattachUrl}
              onChange={(e) => setReattachUrl(e.target.value)}
              placeholder="https://server.com/matches/first-half.mp4"
              className="h-8 w-full min-w-0 sm:w-[240px]"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={readOnly || video.busy || !reattachUrl.trim()}
              onClick={() => {
                void video.attachUrl(reattachUrl).then(() => setReattachUrl(""));
              }}
            >
              <Link2 className="mr-1 h-3.5 w-3.5" /> Attach MP4 URL
            </Button>
          </div>
        </div>
      )}

      {playbackUrl && (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded bg-black">
          <video
            ref={video.videoRef}
            src={playbackUrl}
            preload="metadata"
            playsInline
            controls={false}
            className="h-full w-full object-contain"
            onLoadedMetadata={video.bind.onLoadedMetadata}
            onTimeUpdate={video.bind.onTimeUpdate}
            onSeeking={video.bind.onSeeking}
            onSeeked={video.bind.onSeeked}
            onEnded={video.bind.onEnded}
            onPlay={video.bind.onPlay}
            onPause={video.bind.onPause}
            onWaiting={video.bind.onWaiting}
            onError={video.bind.onError}
            onVolumeChange={video.bind.onVolumeChange}
            onClick={video.togglePlay}
          />
          {playback.loading && (
            <div className="absolute inset-0 grid place-items-center text-xs text-white/80">
              Loading video…
            </div>
          )}
          {playback.error && (
            <div className="absolute inset-x-0 bottom-0 bg-destructive/90 px-2 py-1 text-[11px] text-destructive-foreground">
              {playback.error}
            </div>
          )}
        </div>
      )}

      {source && (
        <div className="space-y-2">
          <Slider
            value={[playback.currentMs]}
            min={0}
            max={Math.max(1000, playback.durationMs ?? source.duration_ms ?? 1000)}
            step={100}
            onValueChange={(v) => video.seekToVideoMs(v[0] ?? 0)}
            disabled={!playbackUrl}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => video.seekBy(-SEEK_STEP_MS)}
              disabled={!playbackUrl}
              title="Back 5s (←)"
            >
              <Rewind className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant={playback.playing ? "secondary" : "default"}
              onClick={video.togglePlay}
              disabled={!playbackUrl}
              title="Play / pause video (Space)"
            >
              {playback.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => video.seekBy(SEEK_STEP_MS)}
              disabled={!playbackUrl}
              title="Forward 5s (→)"
            >
              <FastForward className="h-4 w-4" />
            </Button>
            <span className="font-mono text-xs tabular-nums">
              {formatVideoTime(playback.currentMs)} /{" "}
              {formatVideoTime(playback.durationMs ?? source.duration_ms)}
            </span>
            <Badge variant="outline" className="font-mono text-[11px]">
              match {formatTaggingTime(workspaceMs, period as MatchPeriod)}
            </Badge>
            <Button
              size="icon"
              variant="ghost"
              onClick={video.toggleMuted}
              disabled={!playbackUrl}
              title="Mute / unmute"
            >
              {playback.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </Button>
            <div className="w-20">
              <Slider
                value={[playback.muted ? 0 : Math.round(playback.volume * 100)]}
                min={0}
                max={100}
                step={1}
                onValueChange={(v) => video.setVolume((v[0] ?? 0) / 100)}
                disabled={!playbackUrl}
              />
            </div>
            <Button
              size="icon"
              variant="ghost"
              onClick={video.toggleFullscreen}
              disabled={!playbackUrl}
              title="Fullscreen"
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={readOnly}
              onClick={() => {
                setSettingsUrl(source.kind === "url" ? (source.source_url ?? "") : "");
                setPendingFile(null);
                setSettingsOpen(true);
              }}
              title="Video settings for this half"
            >
              <Settings className="mr-1 h-3.5 w-3.5" /> Video settings
            </Button>
          </div>
        </div>
      )}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Video settings — {label}</DialogTitle>
            <DialogDescription>
              Current source for this half. Replace it with another file or MP4 URL, or remove it.
              Existing event timestamps are preserved.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <div className="rounded border bg-muted/40 p-2 text-xs">
              <div className="font-medium">Current source</div>
              {!source ? (
                <div className="text-muted-foreground">No video attached.</div>
              ) : source.kind === "url" || source.kind === "server" ? (
                <div className="break-all text-muted-foreground">
                  URL: {source.source_url ?? "—"}
                </div>
              ) : (
                <div className="text-muted-foreground">
                  File from computer: {source.file_name ?? "—"}
                  {needsReattach ? " (needs to be attached again)" : ""}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-xs font-medium">Video URL</div>
              <Input
                value={settingsUrl}
                onChange={(e) => {
                  setSettingsUrl(e.target.value);
                  setPendingFile(null);
                }}
                placeholder="https://server.com/matches/first-half.mp4"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={readOnly}
                onClick={() => {
                  settingsPick.current?.click();
                }}
              >
                <FileVideo className="mr-1 h-3.5 w-3.5" /> Choose file from computer
              </Button>
              {pendingFile && (
                <span className="max-w-[220px] truncate text-xs text-muted-foreground">
                  {pendingFile.name}
                </span>
              )}
            </div>
            <input
              ref={settingsPick}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                e.target.value = "";
                if (!file) return;
                setPendingFile(file);
                setSettingsUrl("");
              }}
            />

            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={readOnly || video.busy || !source}
              onClick={() => {
                void video.removeSource().then(() => setSettingsOpen(false));
              }}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove this half's video
            </Button>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={
                readOnly ||
                video.busy ||
                (!pendingFile &&
                  (!settingsUrl.trim() ||
                    (source?.kind === "url" && settingsUrl.trim() === (source.source_url ?? ""))))
              }
              onClick={() => {
                if (pendingFile) {
                  const file = pendingFile;
                  void (
                    source && source.kind === "local_file" && needsReattach
                      ? Promise.resolve(video.reattachFile(file))
                      : video.attachFile(file)
                  ).then(() => {
                    setPendingFile(null);
                    setSettingsOpen(false);
                  });
                  return;
                }
                void video.attachUrl(settingsUrl).then(() => setSettingsOpen(false));
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
