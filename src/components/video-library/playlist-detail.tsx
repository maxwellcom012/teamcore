// Video Library — one playlist: watch it clip by clip, reorder it, share it,
// and prepare a ZIP download of the selected moments.
//
// Every clip comes from the single existing resolver: the timing recorded in
// the Tagging Workspace plus the analyst's pre/post-roll padding.

import { useCallback, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Loader2,
  Play,
  Share2,
  Trash2,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { formatVideoTime } from "@/lib/matches/video-sync";
import {
  DEFAULT_CLIP_ROLL,
  resolveClip,
  type ClipRoll,
  type ResolvedClip,
} from "@/lib/matches/video-clip";
import { clipStatusMessage } from "@/lib/matches/video-clip";
import { getSessionVideoUrl } from "@/components/matches/tagging/video/video-session-urls";
import { ClipPlayerOverlay } from "@/components/matches/maps/video/clip-player-overlay";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import { exportClipsAsZip, triggerDownload, type ClipCutRequest } from "@/lib/video-library/clip-cutter";
import type { ClipExportRow } from "@/lib/video-library/clip-export";
import { usePlaylistClips, usePlaylistMutations } from "./use-playlists";

interface Row {
  itemId: string;
  order: number;
  event: OverlayEvent | null;
  matchId: string | null;
  matchLabel: string;
  playerName: string | null;
  eventLabel: string;
  clip: ResolvedClip | null;
}

const matchLabelOf = (m: { opponent_name: string | null; kickoff_at: string | null }): string => {
  const opponent = m.opponent_name?.trim();
  const date = m.kickoff_at ? new Date(m.kickoff_at) : null;
  const day =
    date && !Number.isNaN(date.getTime())
      ? date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
      : null;
  return `${opponent ? `vs ${opponent}` : "Opponent not recorded"}${day ? ` ${day}` : ""}`;
};

export function PlaylistDetail({ playlistId }: { playlistId: string }) {
  const q = usePlaylistClips(playlistId);
  const { update, removeItems, reorder, recordExport } = usePlaylistMutations(playlistId);
  const [roll, setRoll] = useState<ClipRoll>(DEFAULT_CLIP_ROLL);
  const [openClip, setOpenClip] = useState<ResolvedClip | null>(null);
  const [openMatchId, setOpenMatchId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<{ text: string; value: number } | null>(null);

  const data = q.data;

  const roster = useMemo(() => {
    const map = new Map<string, RosterPlayer>();
    for (const p of data?.players ?? []) map.set(p.id, p as unknown as RosterPlayer);
    return map;
  }, [data]);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const events = new Map((data.events ?? []).map((e) => [e.id, e as unknown as OverlayEvent]));
    const matches = new Map((data.matches ?? []).map((m) => [m.id, m]));
    const sources = (data.sources ?? []) as unknown as VideoSourceRow[];
    return (data.items ?? []).map((item, index) => {
      const event = item.event_id ? (events.get(item.event_id) ?? null) : null;
      const match = item.match_id ? matches.get(item.match_id) : undefined;
      // Sources are filtered per match so a period never resolves to another
      // match's video.
      const matchSources = sources.filter((s) => s.match_id === item.match_id);
      const clip = event
        ? resolveClip({
            event,
            sources: matchSources,
            sessionUrl: (s) => getSessionVideoUrl(s.match_id, s.period),
            roll,
          })
        : null;
      const def = event ? EVENT_DEF_MAP[event.event_type] : undefined;
      return {
        itemId: item.id,
        order: index + 1,
        event,
        matchId: item.match_id,
        matchLabel: match ? matchLabelOf(match) : "Match unavailable",
        playerName: event?.player_id ? (roster.get(event.player_id)?.full_name ?? null) : null,
        eventLabel: def?.label ?? event?.event_type ?? item.label ?? "Moment",
        clip,
      };
    });
  }, [data, roll, roster]);

  const playable = rows.filter((r) => r.clip?.status === "ready");
  const allSelected = selected.size > 0 && selected.size === rows.length;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const move = useCallback(
    (index: number, delta: number) => {
      const target = index + delta;
      if (target < 0 || target >= rows.length) return;
      const ids = rows.map((r) => r.itemId);
      const [moved] = ids.splice(index, 1);
      ids.splice(target, 0, moved!);
      reorder.mutate({ playlist_id: playlistId, ids });
    },
    [rows, reorder, playlistId],
  );

  const playAt = (row: Row) => {
    if (!row.clip) return;
    setOpenMatchId(row.matchId);
    setOpenClip(row.clip);
  };

  const prepareDownload = async () => {
    const chosen = rows.filter((r) => selected.has(r.itemId));
    const list = chosen.length > 0 ? chosen : rows;
    const ready = list.filter((r) => r.clip?.status === "ready" && r.clip.url);
    if (ready.length === 0) {
      toast.error("None of these moments has a playable video");
      return;
    }
    const name = data?.playlist.name ?? "playlist";
    const toRow = (r: Row): ClipExportRow => ({
      order: r.order,
      playerName: r.playerName,
      matchLabel: r.matchLabel,
      eventLabel: r.eventLabel,
      outcome: r.event?.outcome ?? null,
      period: r.event?.period ?? null,
      matchTime: r.event
        ? `${String(r.event.minute ?? 0).padStart(2, "0")}:${String(r.event.second ?? 0).padStart(2, "0")}`
        : null,
      startMs: r.clip?.playStartMs ?? null,
      endMs: r.clip?.playEndMs ?? null,
    });

    const clips: ClipCutRequest[] = ready.map((r) => ({
      ...toRow(r),
      url: r.clip!.url as string,
      playStartMs: r.clip!.playStartMs,
      playEndMs: r.clip!.playEndMs,
    }));
    const skipped: ClipExportRow[] = list
      .filter((r) => !(r.clip?.status === "ready" && r.clip.url))
      .map((r) => ({
        ...toRow(r),
        reason: r.clip ? clipStatusMessage(r.clip.status) : "This moment has no tagged event",
      }));

    setProgress({ text: "Preparing…", value: 0 });
    try {
      const out = await exportClipsAsZip({
        playlistName: name,
        clips,
        skipped,
        onProgress: (p) =>
          setProgress({
            text:
              p.phase === "packing"
                ? "Packing the folder…"
                : p.phase === "done"
                  ? "Finishing…"
                  : `Cutting ${p.index + 1} of ${p.total}: ${p.fileName}`,
            value: Math.round(((p.index + p.clipProgress) / Math.max(1, p.total)) * 100),
          }),
      });
      triggerDownload(out.blob, out.fileName);
      await recordExport.mutateAsync({
        playlist_id: playlistId,
        name,
        clip_count: clips.length + skipped.length,
        ok_count: out.okCount,
        failed_count: out.failedCount + skipped.length,
        size_bytes: out.sizeBytes,
        status: out.okCount === 0 ? "failed" : out.failedCount + skipped.length > 0 ? "partial" : "completed",
      });
      toast.success(
        `${out.okCount} clip${out.okCount === 1 ? "" : "s"} downloaded${
          out.failedCount + skipped.length > 0
            ? ` · ${out.failedCount + skipped.length} skipped (see clips.txt)`
            : ""
        }`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The download could not be prepared");
    } finally {
      setProgress(null);
    }
  };

  if (q.isLoading) return <p className="p-4 text-sm text-muted-foreground">Loading playlist…</p>;
  if (!data) return <p className="p-4 text-sm text-muted-foreground">Playlist not found.</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{data.playlist.name}</h2>
          <p className="text-xs text-muted-foreground">
            {rows.length} moment{rows.length === 1 ? "" : "s"} · {playable.length} with video ·{" "}
            {new Set(rows.map((r) => r.matchId)).size} match
            {new Set(rows.map((r) => r.matchId)).size === 1 ? "" : "es"}
          </p>
        </div>
        {data.playlist.owned && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Share2 className="h-4 w-4" />
            Share with staff
            <Switch
              checked={data.playlist.is_shared}
              onCheckedChange={(v) => update.mutate({ id: playlistId, is_shared: v })}
            />
          </label>
        )}
        <Button size="sm" variant="outline" onClick={() => playAt(playable[0] ?? rows[0]!)} disabled={rows.length === 0}>
          <Play className="mr-1 h-4 w-4" /> Play first
        </Button>
        <Button size="sm" onClick={() => void prepareDownload()} disabled={!!progress}>
          {progress ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-1 h-4 w-4" />
          )}
          Prepare download
        </Button>
      </div>

      {progress && (
        <div className="rounded-md border bg-muted/30 p-3">
          <p className="mb-2 text-xs text-muted-foreground">{progress.text}</p>
          <Progress value={progress.value} />
          <p className="mt-2 text-xs text-muted-foreground">
            Clips are cut in this browser tab — keep it open until the file is saved.
          </p>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Checkbox
          checked={allSelected}
          onCheckedChange={(v) =>
            setSelected(v ? new Set(rows.map((r) => r.itemId)) : new Set<string>())
          }
        />
        Select all · {selected.size} selected (nothing selected downloads the whole playlist)
      </div>

      <ScrollArea className="max-h-[60vh]">
        <div className="space-y-2 pr-2">
          {rows.map((row, index) => (
            <div
              key={row.itemId}
              className="flex items-start gap-2 rounded-md border bg-card p-2 text-sm"
            >
              <Checkbox
                className="mt-1"
                checked={selected.has(row.itemId)}
                onCheckedChange={() => toggle(row.itemId)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {String(row.order).padStart(2, "0")}
                  </span>
                  <span className="font-medium">{row.eventLabel}</span>
                  {row.event?.outcome && (
                    <Badge variant="secondary" className="capitalize">
                      {row.event.outcome.replace(/_/g, " ")}
                    </Badge>
                  )}
                  {row.clip?.status === "ready" ? (
                    <Badge variant="outline" className="tabular-nums">
                      {formatVideoTime(row.clip.playStartMs)} – {formatVideoTime(row.clip.playEndMs)}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-muted-foreground">
                      <VideoOff className="h-3 w-3" /> No video
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {row.playerName ?? "Unassigned"} · {row.matchLabel}
                  {row.event
                    ? ` · ${String(row.event.minute ?? 0).padStart(2, "0")}:${String(row.event.second ?? 0).padStart(2, "0")}`
                    : ""}
                </p>
                {row.clip && row.clip.status !== "ready" && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {clipStatusMessage(row.clip.status)}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="icon" variant="ghost" onClick={() => playAt(row)} title="Play">
                  <Play className="h-4 w-4" />
                </Button>
                {data.playlist.owned && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => move(index, -1)}
                      title="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => move(index, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeItems.mutate({ ids: [row.itemId] })}
                      title="Remove"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              This playlist is empty. Add moments from Match Visualization, Team Profile, Player
              Analysis or My Stats using “Add to playlist”.
            </p>
          )}
        </div>
      </ScrollArea>

      <ClipPlayerOverlay
        clip={openClip}
        roster={roster}
        roll={roll}
        matchId={openMatchId}
        onRollChange={setRoll}
        onClose={() => setOpenClip(null)}
      />
    </div>
  );
}
