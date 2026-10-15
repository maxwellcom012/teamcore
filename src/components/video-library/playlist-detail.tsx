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
  RotateCcw,
  Scissors,
  Share2,
  Trash2,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { setPlaylistItemTrim } from "@/lib/clip-playlists.functions";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { ClipCutRequest } from "@/lib/video-library/clip-cutter";
import { enqueueExportJob } from "@/lib/video-library/export-queue";
import { usePermissions } from "@/hooks/use-permissions";
import type { ClipExportRow } from "@/lib/video-library/clip-export";
import { playlistKeys, usePlaylistClips, usePlaylistMutations } from "./use-playlists";
import { useVideoLibrarySettings } from "./use-video-library-settings";
import { PlaylistAssign } from "./playlist-assign";

interface Row {
  itemId: string;
  order: number;
  event: OverlayEvent | null;
  matchId: string | null;
  matchLabel: string;
  playerName: string | null;
  eventLabel: string;
  clip: ResolvedClip | null;
  /** True when the clip uses a playlist-only start/end. */
  trimmed: boolean;
}

const parseTime = (v: string): number | null => {
  const parts = v.trim().split(":").map((x) => Number(x));
  if (parts.length === 0 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0))
    return null;
  return Math.round(parts.reduce((acc, n) => acc * 60 + n, 0) * 1000);
};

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
  const { hasPermission, player } = usePermissions();
  const { effective: librarySettings } = useVideoLibrarySettings();
  const isPlayerAccount = !!player;
  const canAssign = hasPermission("video_library.assign");
  // A player can only download when the club allows it.
  const canDownload =
    hasPermission("video_library.download") &&
    (!isPlayerAccount || librarySettings.players_can_download);
  const [roll, setRoll] = useState<ClipRoll>(DEFAULT_CLIP_ROLL);
  const [openClip, setOpenClip] = useState<ResolvedClip | null>(null);
  const [openMatchId, setOpenMatchId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [queueing, setQueueing] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ start: "", end: "" });
  const [savingTrim, setSavingTrim] = useState(false);
  const qc = useQueryClient();

  const startEdit = (row: Row) => {
    if (!row.clip) return;
    setEditing(row.itemId);
    setDraft({ start: formatVideoTime(row.clip.playStartMs), end: formatVideoTime(row.clip.playEndMs) });
  };
  const nudge = (key: "start" | "end", delta: number) =>
    setDraft((d) => {
      const ms = parseTime(d[key]);
      return ms == null ? d : { ...d, [key]: formatVideoTime(Math.max(0, ms + delta)) };
    });
  const saveTrim = async (row: Row, reset = false) => {
    const start = reset ? null : parseTime(draft.start);
    const end = reset ? null : parseTime(draft.end);
    if (!reset && (start == null || end == null || end <= start)) {
      toast.error("Enter a start and end like 37:40, with end after start");
      return;
    }
    setSavingTrim(true);
    try {
      await setPlaylistItemTrim({ data: { id: row.itemId, start_ms: start, end_ms: end } });
      await qc.invalidateQueries({ queryKey: playlistKeys.detail(playlistId) });
      toast.success(reset ? "Back to the tagged timing" : "Clip times saved for this playlist");
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save clip times");
    } finally {
      setSavingTrim(false);
    }
  };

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
      // Playlist-only trim overrides the padded window; tagged timing stays intact.
      const inMs = item.in_offset_ms;
      const outMs = item.out_offset_ms;
      const trimmed = !!clip && clip.status !== "no-timing" && inMs != null && outMs != null && outMs > inMs;
      const finalClip = trimmed && clip ? { ...clip, playStartMs: inMs!, playEndMs: outMs! } : clip;
      const def = event ? EVENT_DEF_MAP[event.event_type] : undefined;
      return {
        itemId: item.id,
        order: index + 1,
        event,
        matchId: item.match_id,
        matchLabel: match ? matchLabelOf(match) : "Match unavailable",
        playerName: event?.player_id ? (roster.get(event.player_id)?.full_name ?? null) : null,
        eventLabel: def?.label ?? event?.event_type ?? item.label ?? "Moment",
        clip: finalClip,
        trimmed,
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

    setQueueing(true);
    try {
      // The job is recorded first so it shows in Downloads straight away, then
      // the on-device queue cuts the clips one by one and survives reloads.
      const row = await recordExport.mutateAsync({
        playlist_id: playlistId,
        name,
        clip_count: clips.length + skipped.length,
        ok_count: 0,
        ready_count: 0,
        failed_count: skipped.length,
        size_bytes: 0,
        status: "preparing",
      });
      await enqueueExportJob({
        id: row.id,
        playlistId,
        playlistName: name,
        clips,
        skipped,
      });
      toast.success(
        `Preparing ${clips.length} clip${clips.length === 1 ? "" : "s"} — follow it in Downloads. You can leave the app and come back.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The download could not be started");
    } finally {
      setQueueing(false);
    }
  };

  if (q.isLoading) return <p className="p-4 text-sm text-muted-foreground">Loading playlist…</p>;
  if (!data) return <p className="p-4 text-sm text-muted-foreground">Playlist not found.</p>;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{data.playlist.name}</h2>
          <p className="text-xs text-muted-foreground">
            {rows.length} moment{rows.length === 1 ? "" : "s"} · {playable.length} with video ·{" "}
            {new Set(rows.map((r) => r.matchId)).size} match
            {new Set(rows.map((r) => r.matchId)).size === 1 ? "" : "es"}
          </p>
        </div>
        {data.playlist.owned && librarySettings.staff_can_share && (
          <label className="flex items-center justify-end gap-2 text-xs text-muted-foreground sm:justify-start">
            <Share2 className="h-4 w-4" />
            Share with staff
            <Switch
              checked={data.playlist.is_shared}
              onCheckedChange={(v) => update.mutate({ id: playlistId, is_shared: v })}
            />
          </label>
        )}
        <Button className="w-full sm:w-auto" size="sm" variant="outline" onClick={() => {
          const first = playable[0] ?? rows[0];
          if (first) playAt(first);
        }} disabled={rows.length === 0}>
          <Play className="mr-1 h-4 w-4" /> Play first
        </Button>
        {canDownload && (
          <Button className="w-full sm:w-auto" size="sm" onClick={() => void prepareDownload()} disabled={queueing}>
            {queueing ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-1 h-4 w-4" />
            )}
            Prepare download
          </Button>
        )}
      </div>

      {data.playlist.owned && canAssign && <PlaylistAssign playlistId={playlistId} />}

      {isPlayerAccount && !librarySettings.players_can_download && (
        <p className="rounded-md border border-dashed p-2 text-xs text-muted-foreground">
          This playlist is watch-only on your account.
        </p>
      )}

      <div className="flex min-w-0 items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Checkbox
          checked={allSelected}
          onCheckedChange={(v) =>
            setSelected(v ? new Set(rows.map((r) => r.itemId)) : new Set<string>())
          }
        />
        <span>Select all · {selected.size} selected <span className="block sm:inline">(nothing selected downloads the whole playlist)</span></span>
      </div>

      <ScrollArea className="max-h-[60vh]">
        <div className="space-y-2 pr-2">
          {rows.map((row, index) => (
            <div
              key={row.itemId}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-md border bg-card p-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)_auto]"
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
                  ) : null}
                  {row.trimmed && <Badge className="gap-1"><Scissors className="h-3 w-3" /> Trimmed</Badge>}
                  {row.clip?.status === "ready" ? null : (
                  ) : (
                    <Badge variant="outline" className="gap-1 text-muted-foreground">
                      <VideoOff className="h-3 w-3" /> No video
                    </Badge>
                  )}
                </div>
                {editing === row.itemId && row.clip && (
                  <div className="mt-2 space-y-2 rounded-md border bg-muted/40 p-2">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(["start", "end"] as const).map((key) => (
                        <label key={key} className="flex items-center gap-1 text-xs">
                          <span className="w-10 capitalize text-muted-foreground">{key}</span>
                          <Button size="sm" variant="outline" className="h-8 px-2" onClick={() => nudge(key, -1000)}>−1s</Button>
                          <Input
                            className="h-8 w-24 text-center tabular-nums"
                            value={draft[key]}
                            onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                          />
                          <Button size="sm" variant="outline" className="h-8 px-2" onClick={() => nudge(key, 1000)}>+1s</Button>
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Saved for this playlist only. The tagged event timing is not changed.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={savingTrim} onClick={() => void saveTrim(row)}>Save</Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const s = parseTime(draft.start);
                          const e = parseTime(draft.end);
                          if (s == null || e == null || e <= s || !row.clip) return;
                          setOpenMatchId(row.matchId);
                          setOpenClip({ ...row.clip, playStartMs: s, playEndMs: e });
                        }}
                      >
                        <Play className="mr-1 h-4 w-4" /> Preview
                      </Button>
                      {row.trimmed && (
                        <Button size="sm" variant="ghost" disabled={savingTrim} onClick={() => void saveTrim(row, true)}>
                          <RotateCcw className="mr-1 h-4 w-4" /> Reset
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                    </div>
                  </div>
                )}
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
              <div className="col-start-2 flex min-w-0 items-center justify-end gap-1 sm:col-start-3 sm:row-start-1">
                <Button size="icon" variant="ghost" onClick={() => playAt(row)} title="Play">
                  <Play className="h-4 w-4" />
                </Button>
                {data.playlist.owned && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={!row.clip || row.clip.status === "no-timing"}
                      onClick={() => (editing === row.itemId ? setEditing(null) : startEdit(row))}
                      title="Set start and end"
                    >
                      <Scissors className="h-4 w-4" />
                    </Button>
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
