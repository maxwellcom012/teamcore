// Video Library — playlists built across matches, plus the download history.

import { useEffect, useMemo, useState } from "react";
import {
  Download,
  Film,
  Folder,
  ListVideo,
  Loader2,
  Plus,
  Settings,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";
import { triggerDownload } from "@/lib/video-library/clip-cutter";
import {
  buildExportZip,
  cancelExportJob,
  deleteExportJob,
} from "@/lib/video-library/export-queue";
import { PlaylistDetail } from "./playlist-detail";
import { VideoLibrarySettingsPanel } from "./video-library-settings-panel";
import { useVideoLibrarySettings } from "./use-video-library-settings";
import {
  useClipExports,
  useExportQueue,
  usePlaylistMutations,
  usePlaylists,
} from "./use-playlists";

const size = (bytes: number | null | undefined): string => {
  if (bytes == null || bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
};

const when = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};

export function VideoLibraryView() {
  const listsQ = usePlaylists();
  const exportsQ = useClipExports();
  const jobs = useExportQueue();
  const { create, remove, deleteExports } = usePlaylistMutations();
  const { hasPermission, player } = usePermissions();
  const { effective: librarySettings } = useVideoLibrarySettings();
  const isPlayerAccount = !!player;
  const canManageSettings = hasPermission("video_library.settings");
  // Players create nothing here: they only watch what was assigned to them.
  const canCreate = !isPlayerAccount;
  const canDownload =
    hasPermission("video_library.download") &&
    (!isPlayerAccount || librarySettings.players_can_download);
  const [name, setName] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  const lists = listsQ.data ?? [];
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("playlist");
    if (requested && listsQ.data?.some(list => list.id === requested)) setOpenId(requested);
  }, [listsQ.data]);
  const active = openId ?? lists[0]?.id ?? null;
  const exportRows = useMemo(() => exportsQ.data ?? [], [exportsQ.data]);
  const allPicked = picked.size > 0 && picked.size === exportRows.length;

  const createList = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const created = await create.mutateAsync({ name: trimmed });
      setName("");
      setOpenId(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the playlist");
    }
  };

  const togglePick = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const deletePicked = async () => {
    const ids = [...picked];
    if (ids.length === 0) return;
    try {
      for (const id of ids) await deleteExportJob(id);
      await deleteExports.mutateAsync({ ids });
      setPicked(new Set());
      toast.success(`${ids.length} download${ids.length === 1 ? "" : "s"} removed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove these downloads");
    }
  };

  const download = async (id: string) => {
    setBusy(id);
    try {
      const out = await buildExportZip(id);
      if (!out) {
        toast.error("The clips for this download are not on this device any more");
        return;
      }
      triggerDownload(out.blob, out.fileName);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not pack this folder");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:p-1 md:p-3">
      <header>
        <h1 className="text-xl font-semibold">Video Library</h1>
        <p className="text-sm text-muted-foreground">
          {isPlayerAccount
            ? "The clip playlists your coaches shared with you. Tap a playlist to watch its moments."
            : "Build playlists from tagged moments across any match, player or sequence, then download them as one folder of clips."}
        </p>
      </header>

      <Tabs defaultValue="playlists">
        <TabsList>
          <TabsTrigger value="playlists">
            <ListVideo className="mr-1 h-4 w-4" /> Playlists
          </TabsTrigger>
          {canDownload && (
            <TabsTrigger value="downloads">
              <Folder className="mr-1 h-4 w-4" /> Downloads
            </TabsTrigger>
          )}
          {canManageSettings && (
            <TabsTrigger value="settings">
              <Settings className="mr-1 h-4 w-4" /> Settings
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="playlists" className="mt-4">
          <div className="grid min-w-0 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <Card className="min-w-0">
              <CardContent className="space-y-2 p-3">
                {canCreate && (
                  <div className="flex gap-1">
                    <Input
                      value={name}
                      placeholder="New playlist name"
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void createList();
                      }}
                      className="h-9"
                    />
                    <Button
                      className="h-9"
                      onClick={() => void createList()}
                      disabled={!name.trim() || create.isPending}
                    >
                      {create.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                )}
                {listsQ.isLoading && (
                  <p className="p-2 text-sm text-muted-foreground">Loading playlists…</p>
                )}
                {!listsQ.isLoading && lists.length === 0 && (
                  <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                    {isPlayerAccount
                      ? "Nothing has been shared with you yet. Your coach will send clips here."
                      : "No playlists yet. Name one above, then add moments from any video surface."}
                  </p>
                )}

                <div className="space-y-1">
                  {lists.map((l) => (
                    <div
                      key={l.id}
                      className={cn(
                        "flex items-center gap-2 rounded-md px-2 py-2 text-sm",
                        active === l.id ? "bg-muted" : "hover:bg-muted/60",
                      )}
                    >
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => setOpenId(l.id)}
                      >
                        <span className="block truncate font-medium">{l.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {l.item_count} moment{l.item_count === 1 ? "" : "s"} · {l.match_count}{" "}
                          match{l.match_count === 1 ? "" : "es"}
                        </span>
                      </button>
                      {l.is_shared && (
                        <Badge variant="outline" className="gap-1 text-xs">
                          <Share2 className="h-3 w-3" /> Shared
                        </Badge>
                      )}
                      {l.owned && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Delete playlist"
                          onClick={() => {
                            remove.mutate({ id: l.id });
                            if (active === l.id) setOpenId(null);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardContent className="p-3">
                {active ? (
                  <PlaylistDetail playlistId={active} />
                ) : (
                  <p className="p-6 text-center text-sm text-muted-foreground">
                    Select a playlist to watch or download it.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {canDownload && (
          <TabsContent value="downloads" className="mt-4">
            <Card>
              <CardContent className="space-y-2 p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b pb-2 sm:flex sm:flex-wrap">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={allPicked}
                      onCheckedChange={(v) =>
                        setPicked(v ? new Set(exportRows.map((e) => e.id)) : new Set<string>())
                      }
                    />
                    Select all
                  </label>
                  <span className="text-xs text-muted-foreground">{picked.size} selected</span>
                  <div className="hidden flex-1 sm:block" />
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={picked.size === 0 || deleteExports.isPending}
                    onClick={() => void deletePicked()}
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete selected
                  </Button>
                </div>

                {exportsQ.isLoading && (
                  <p className="p-2 text-sm text-muted-foreground">Loading downloads…</p>
                )}
                {!exportsQ.isLoading && exportRows.length === 0 && (
                  <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                    Nothing prepared yet. Open a playlist and choose “Prepare download”.
                  </p>
                )}

                {exportRows.map((e) => {
                  const job = jobs[e.id];
                  const readyCount = job?.readyCount ?? (e.ready_count || e.ok_count);
                  const preparing = (job?.status ?? e.status) === "preparing";
                  const onThisDevice = !!job;
                  const total = job?.total ?? e.clip_count;
                  const percent = total > 0 ? Math.round((readyCount / total) * 100) : 0;
                  const status = preparing
                    ? "preparing"
                    : onThisDevice
                      ? (job?.status ?? e.status)
                      : e.status;
                  return (
                    <div key={e.id} className="rounded-md border bg-card p-3 text-sm">
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap">
                        <Checkbox
                          checked={picked.has(e.id)}
                          onCheckedChange={() => togglePick(e.id)}
                        />
                        <Film className="h-4 w-4 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate font-medium">{e.name}</span>
                        <Badge
                          variant={
                            status === "completed" || status === "ready" ? "secondary" : "outline"
                          }
                          className="capitalize"
                        >
                          {status === "ready" ? "completed" : status}
                        </Badge>
                        <span className="col-span-3 text-xs text-muted-foreground sm:col-span-1">
                          {readyCount} of {total} clips ·{" "}
                          {size(job?.sizeBytes ?? e.size_bytes) } · {when(e.created_at)}
                        </span>
                        {preparing ? (
                          <Button
                            size="sm"
                            className="col-span-3 w-full sm:col-span-1 sm:w-auto"
                            variant="ghost"
                            onClick={() => void cancelExportJob(e.id)}
                          >
                            <X className="mr-1 h-4 w-4" /> Cancel
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            className="col-span-3 w-full sm:col-span-1 sm:w-auto"
                            variant="ghost"
                            disabled={!onThisDevice || readyCount === 0 || busy === e.id}
                            onClick={() => void download(e.id)}
                          >
                            {busy === e.id ? (
                              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                            ) : (
                              <Download className="mr-1 h-4 w-4" />
                            )}
                            Download folder
                          </Button>
                        )}
                        <Button
                          size="sm"
                          className="col-span-3 w-full sm:col-span-1 sm:w-auto"
                          variant="ghost"
                          onClick={() => setOpenId(e.playlist_id ?? null)}
                          disabled={!e.playlist_id}
                        >
                          Open playlist
                        </Button>
                      </div>
                      {preparing && (
                        <div className="mt-2 space-y-1">
                          <Progress value={percent} />
                          <p className="text-xs text-muted-foreground">
                            {job?.activeFileName
                              ? `Cutting ${job.activeFileName}…`
                              : "Waiting for its turn…"}{" "}
                            You can leave this page or close the app — it continues where it stopped.
                          </p>
                        </div>
                      )}
                      {!preparing && !onThisDevice && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Prepared on another device or browser, so the folder cannot be saved from
                          here. Prepare it again to download it on this device.
                        </p>
                      )}
                    </div>
                  );
                })}

                <p className="px-1 pt-1 text-xs text-muted-foreground">
                  Clips are cut and kept on this device, so nothing is uploaded anywhere — this list
                  is the record of what was prepared and when.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {canManageSettings && (
          <TabsContent value="settings" className="mt-4">
            <VideoLibrarySettingsPanel />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
