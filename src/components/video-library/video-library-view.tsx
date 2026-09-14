// Video Library — playlists built across matches, plus the download history.

import { useState } from "react";
import { Film, Folder, ListVideo, Loader2, Plus, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { PlaylistDetail } from "./playlist-detail";
import { useClipExports, usePlaylistMutations, usePlaylists } from "./use-playlists";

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
  const { create, remove } = usePlaylistMutations();
  const [name, setName] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const lists = listsQ.data ?? [];
  const active = openId ?? lists[0]?.id ?? null;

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

  return (
    <div className="space-y-4 p-4 md:p-6">
      <header>
        <h1 className="text-xl font-semibold">Video Library</h1>
        <p className="text-sm text-muted-foreground">
          Build playlists from tagged moments across any match, player or sequence, then download
          them as one folder of clips.
        </p>
      </header>

      <Tabs defaultValue="playlists">
        <TabsList>
          <TabsTrigger value="playlists">
            <ListVideo className="mr-1 h-4 w-4" /> Playlists
          </TabsTrigger>
          <TabsTrigger value="downloads">
            <Folder className="mr-1 h-4 w-4" /> Downloads
          </TabsTrigger>
        </TabsList>

        <TabsContent value="playlists" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
            <Card>
              <CardContent className="space-y-2 p-3">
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
                {listsQ.isLoading && (
                  <p className="p-2 text-sm text-muted-foreground">Loading playlists…</p>
                )}
                {!listsQ.isLoading && lists.length === 0 && (
                  <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                    No playlists yet. Name one above, then add moments from any video surface.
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

            <Card>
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

        <TabsContent value="downloads" className="mt-4">
          <Card>
            <CardContent className="space-y-2 p-3">
              {exportsQ.isLoading && (
                <p className="p-2 text-sm text-muted-foreground">Loading downloads…</p>
              )}
              {!exportsQ.isLoading && (exportsQ.data ?? []).length === 0 && (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nothing downloaded yet. Open a playlist and choose “Prepare download”.
                </p>
              )}
              {(exportsQ.data ?? []).map((e) => (
                <div
                  key={e.id}
                  className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3 text-sm"
                >
                  <Film className="h-4 w-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-medium">{e.name}</span>
                  <Badge
                    variant={e.status === "completed" ? "secondary" : "outline"}
                    className="capitalize"
                  >
                    {e.status}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {e.ok_count} of {e.clip_count} clips · {size(e.size_bytes)} · {when(e.created_at)}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpenId(e.playlist_id ?? null)}
                    disabled={!e.playlist_id}
                  >
                    Open playlist
                  </Button>
                </div>
              ))}
              <p className="px-1 pt-1 text-xs text-muted-foreground">
                Clips are cut in your browser, so the ZIP file itself is saved to your device — this
                list is the record of what was exported and when.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
