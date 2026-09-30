// Assign one playlist to individual players. A player only ever sees the
// playlists assigned here, and gets an in-app alert when that is enabled.

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { listPlayers } from "@/lib/players.functions";
import {
  listPlaylistRecipients,
  setPlaylistRecipients,
} from "@/lib/clip-playlists.functions";
import { useVideoLibrarySettings } from "./use-video-library-settings";

export function PlaylistAssign({ playlistId }: { playlistId: string }) {
  const qc = useQueryClient();
  const { effective } = useVideoLibrarySettings();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const rosterQ = useQuery({
    queryKey: ["video-library", "roster"],
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 100 } }),
    staleTime: 5 * 60_000,
  });

  const recipientsQ = useQuery({
    queryKey: ["video-library", "recipients", playlistId],
    queryFn: () => listPlaylistRecipients({ data: { playlist_id: playlistId } }),
  });

  useEffect(() => {
    if (recipientsQ.data) setPicked(new Set(recipientsQ.data.map((r) => r.player_id)));
  }, [recipientsQ.data]);

  const save = useMutation({
    mutationFn: () =>
      setPlaylistRecipients({ data: { playlist_id: playlistId, player_ids: [...picked] } }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["video-library", "recipients", playlistId] });
      toast.success(
        res.added > 0
          ? `Assigned to ${res.added} player${res.added === 1 ? "" : "s"}${
              res.notified > 0 ? " — they were notified" : ""
            }`
          : "Assignments updated",
      );
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not update the assignments"),
  });

  const rows = useMemo(() => {
    const all = rosterQ.data?.rows ?? [];
    const term = search.trim().toLowerCase();
    return term
      ? all.filter((p) => (p.full_name ?? "").toLowerCase().includes(term))
      : all;
  }, [rosterQ.data, search]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <UserCheck className="h-4 w-4" />
          Assigned players
          <span className="text-xs font-normal text-muted-foreground">{picked.size} selected</span>
        </div>
        <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          Save assignments
        </Button>
      </div>

      {!effective.players_enabled && (
        <p className="rounded border border-dashed p-2 text-xs text-muted-foreground">
          Player access to the video library is turned off in settings, so assignments stay hidden
          from players until it is turned back on.
        </p>
      )}

      <Input
        value={search}
        placeholder="Search players"
        onChange={(e) => setSearch(e.target.value)}
        className="h-9"
      />

      {rosterQ.isLoading ? (
        <p className="p-2 text-xs text-muted-foreground">Loading squad…</p>
      ) : rosterQ.error ? (
        <p className="p-2 text-xs text-muted-foreground">
          The squad list is not available for your account, so assignments cannot be edited here.
        </p>
      ) : rows.length === 0 ? (
        <p className="p-2 text-xs text-muted-foreground">No players match this search.</p>
      ) : (
        <ScrollArea className="h-48">
          <div className="space-y-1 pr-2">
            {rows.map((p) => (
              <label
                key={p.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted/60"
              >
                <Checkbox checked={picked.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                <span className="min-w-0 flex-1 truncate">
                  {p.jersey_number != null && (
                    <span className="mr-2 text-xs text-muted-foreground">#{p.jersey_number}</span>
                  )}
                  {p.full_name ?? "Unnamed player"}
                </span>
              </label>
            ))}
          </div>
        </ScrollArea>
      )}

      <p className="text-xs text-muted-foreground">
        Players see only the playlists listed here, and only their own download history.
      </p>
    </div>
  );
}
