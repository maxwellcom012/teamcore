// One shared "Add to playlist" control, used by every surface that already
// plays video: Match Visualization, Team Profile, Player Analysis and My Stats.
// It never invents a clip — it stores a reference to the tagged event.

import { useState } from "react";
import { Check, ListPlus, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { usePlaylistMutations, usePlaylists } from "./use-playlists";

export interface PlaylistTarget {
  kind?: "event" | "sequence";
  matchId: string;
  eventId?: string | null;
  sequenceId?: string | null;
  label?: string | null;
  /** Absolute video window (ms) for a whole sequence; null = tagged timing. */
  startMs?: number | null;
  endMs?: number | null;
}

export function AddToPlaylistButton({
  items,
  size = "sm",
  variant = "outline",
  label: labelProp,
}: {
  items: PlaylistTarget[];
  size?: "sm" | "default";
  variant?: "outline" | "secondary" | "ghost";
  label?: string;
}) {
  const label = labelProp ?? "Add to playlist";
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const listsQ = usePlaylists();
  const { create, addItems } = usePlaylistMutations();

  const owned = (listsQ.data ?? []).filter((l) => l.owned);
  const payload = items
    .filter((i) => i.matchId && (i.eventId || i.sequenceId))
    .map((i) => ({
      kind: i.kind ?? "event",
      match_id: i.matchId,
      event_id: i.eventId ?? null,
      sequence_id: i.sequenceId ?? null,
      label: i.label ?? null,
      in_offset_ms: i.startMs ?? null,
      out_offset_ms: i.endMs ?? null,
    }));

  const addTo = async (playlistId: string, playlistName: string) => {
    if (payload.length === 0) {
      toast.error("Nothing to add");
      return;
    }
    setBusyId(playlistId);
    try {
      const res = await addItems.mutateAsync({ playlist_id: playlistId, items: payload });
      toast.success(
        res.added > 0
          ? `${res.added} moment${res.added === 1 ? "" : "s"} added to “${playlistName}”`
          : "Already in this playlist",
      );
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add to the playlist");
    } finally {
      setBusyId(null);
    }
  };

  const createAndAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const created = await create.mutateAsync({ name: trimmed });
      setName("");
      await addTo(created.id, created.name);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the playlist");
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size={size} variant={variant} disabled={payload.length === 0}>
          <ListPlus className="mr-1 h-4 w-4" />
          {label}
          {payload.length > 1 ? ` (${payload.length})` : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2">
        <p className="px-1 pb-2 text-xs text-muted-foreground">
          Add {payload.length} moment{payload.length === 1 ? "" : "s"} to a playlist
        </p>
        <div className="mb-2 flex gap-1">
          <Input
            value={name}
            placeholder="New playlist name"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void createAndAdd();
            }}
            className="h-8 text-sm"
          />
          <Button
            size="sm"
            className="h-8"
            onClick={() => void createAndAdd()}
            disabled={!name.trim() || create.isPending}
          >
            {create.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
          </Button>
        </div>
        <ScrollArea className="max-h-56">
          <div className="space-y-1">
            {listsQ.isLoading && (
              <p className="px-1 py-2 text-xs text-muted-foreground">Loading playlists…</p>
            )}
            {!listsQ.isLoading && owned.length === 0 && (
              <p className="px-1 py-2 text-xs text-muted-foreground">
                No playlists yet — name one above.
              </p>
            )}
            {owned.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => void addTo(l.id, l.name)}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span className="truncate">{l.name}</span>
                <span className="ml-2 flex items-center gap-1 text-xs text-muted-foreground">
                  {l.item_count}
                  {busyId === l.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Check className="h-3 w-3 opacity-0" />
                  )}
                </span>
              </button>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
