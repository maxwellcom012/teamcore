// Saved playlists for the Sequence Workspace (Phase 7.8).
//
// The analyst builds a named playlist out of whole sequences and single events,
// reorders it, plays it clip by clip and exports the clip list. Playback always
// goes through the shared ClipPlayer resolver — clips are never fabricated, and
// items whose events have no video timing say so instead of failing silently.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  ListVideo,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
  VideoOff,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { useClipPlayer } from "@/components/matches/maps/video/clip-player-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { MatchSequence } from "@/lib/sequences";
import {
  addItem,
  containsRef,
  createPlaylist,
  loadPlaylists,
  moveItem,
  playbackEventIds,
  playlistExport,
  removeItem,
  renamePlaylist,
  savePlaylists,
  type ClipPlaylist,
} from "@/lib/matches/clip-playlists";
import { SEQUENCE_OUTCOME_LABEL, SEQUENCE_TYPE_LABEL } from "./sequence-labels";

function download(name: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[^\w-]+/g, "-").toLowerCase()}-clips.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function SequencePlaylistPanel({
  matchId,
  matchLabel,
  sequence,
  sequenceEvents,
  selectedEvent,
  eventsById,
}: {
  matchId: string;
  matchLabel: string;
  sequence: MatchSequence | null;
  /** Ordered member events of the selected sequence. */
  sequenceEvents: OverlayEvent[];
  /** The event marker currently selected on the map, if any. */
  selectedEvent: OverlayEvent | null;
  eventsById: Map<string, OverlayEvent>;
}) {
  const { openClip, clipStatus } = useClipPlayer();
  const [lists, setLists] = useState<ClipPlaylist[]>(() => loadPlaylists(matchId));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    setLists(loadPlaylists(matchId));
  }, [matchId]);

  const persist = useCallback(
    (next: ClipPlaylist[]) => {
      setLists(next);
      savePlaylists(matchId, next);
    },
    [matchId],
  );

  const active = useMemo(
    () => lists.find((l) => l.id === activeId) ?? lists[0] ?? null,
    [lists, activeId],
  );

  const update = (next: ClipPlaylist) =>
    persist(lists.map((l) => (l.id === next.id ? next : l)));

  const create = () => {
    const list = createPlaylist(newName);
    persist([...lists, list]);
    setActiveId(list.id);
    setNewName("");
  };

  const addSequence = () => {
    if (!active || !sequence) return;
    update(
      addItem(active, {
        kind: "sequence",
        refId: sequence.sequence_id,
        eventIds: sequence.event_ids,
        label: `#${sequence.index} ${SEQUENCE_TYPE_LABEL[sequence.sequence_type]} → ${
          SEQUENCE_OUTCOME_LABEL[sequence.outcome]
        }`,
      }),
    );
  };

  const addEvent = () => {
    if (!active || !selectedEvent) return;
    const label = EVENT_DEF_MAP[selectedEvent.event_type]?.label ?? selectedEvent.event_type;
    update(
      addItem(active, {
        kind: "event",
        refId: selectedEvent.id,
        eventIds: [selectedEvent.id],
        label: `${label} · ${selectedEvent.minute ?? "—"}'`,
      }),
    );
  };

  const playable = useMemo(() => {
    if (!active) return [];
    return playbackEventIds(active)
      .map((id) => eventsById.get(id))
      .filter((e): e is OverlayEvent => e != null && clipStatus(e) === "ready");
  }, [active, eventsById, clipStatus]);

  const playAt = (index: number) => {
    const clip = playable[index];
    if (!clip) return;
    setCursor(index);
    openClip(clip);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2" data-testid="sequence-playlists">
      {/* Playlist chooser + creation */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Select value={active?.id ?? ""} onValueChange={setActiveId}>
          <SelectTrigger className="h-8 w-[190px] text-xs">
            <SelectValue placeholder={lists.length ? "Choose playlist" : "No playlists yet"} />
          </SelectTrigger>
          <SelectContent>
            {lists.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.name} ({l.items.length})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New playlist name"
          className="h-8 w-[170px] text-xs"
          onKeyDown={(e) => {
            if (e.key === "Enter") create();
          }}
        />
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={create}>
          <Plus className="mr-1 h-3.5 w-3.5" /> Create playlist
        </Button>
      </div>

      {active ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              value={active.name}
              onChange={(e) => update(renamePlaylist(active, e.target.value))}
              className="h-8 w-[200px] text-xs"
              aria-label="Playlist name"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={!sequence || containsRef(active, "sequence", sequence.sequence_id)}
              onClick={addSequence}
            >
              <ListVideo className="mr-1 h-3.5 w-3.5" /> Add sequence
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={!selectedEvent || containsRef(active, "event", selectedEvent.id)}
              onClick={addEvent}
              title={selectedEvent ? undefined : "Select an event marker on the map first"}
            >
              <Plus className="mr-1 h-3.5 w-3.5" /> Add selected event
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={active.items.length === 0}
              onClick={() => download(active.name, playlistExport(active, matchLabel))}
            >
              <Download className="mr-1 h-3.5 w-3.5" /> Export clip list
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              className="h-8 text-xs"
              disabled={playable.length === 0}
              onClick={() => playAt(0)}
            >
              <Play className="mr-1 h-3.5 w-3.5" /> Play from start
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={cursor <= 0}
              onClick={() => playAt(cursor - 1)}
            >
              <SkipBack className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={cursor >= playable.length - 1}
              onClick={() => playAt(cursor + 1)}
            >
              <SkipForward className="h-3.5 w-3.5" />
            </Button>
            <span className="text-[11px] text-muted-foreground">
              {playable.length > 0
                ? `${playable.length} clip${playable.length > 1 ? "s" : ""} playable of ${
                    playbackEventIds(active).length
                  } tagged events`
                : "No event in this playlist has a video timestamp yet"}
            </span>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col gap-1 pr-2">
              {active.items.length === 0 && (
                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  Empty playlist. Add the selected sequence, or select an event marker on the map
                  and add that single event.
                </p>
              )}
              {active.items.map((item, index) => {
                const clips = item.eventIds
                  .map((id) => eventsById.get(id))
                  .filter((e): e is OverlayEvent => e != null);
                const ready = clips.filter((e) => clipStatus(e) === "ready");
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs",
                      ready.length === 0 && "border-dashed text-muted-foreground",
                    )}
                  >
                    <span className="tabular-nums text-muted-foreground">{index + 1}</span>
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      {item.kind === "sequence" ? "Sequence" : "Event"}
                    </Badge>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {ready.length === 0 ? (
                      <span className="flex items-center gap-1 text-[10px]">
                        <VideoOff className="h-3 w-3" /> No video
                      </span>
                    ) : (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        aria-label="Play item"
                        onClick={() => openClip(ready[0]!)}
                      >
                        <Play className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      aria-label="Move up"
                      disabled={index === 0}
                      onClick={() => update(moveItem(active, item.id, -1))}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      aria-label="Move down"
                      disabled={index === active.items.length - 1}
                      onClick={() => update(moveItem(active, item.id, 1))}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      aria-label="Remove from playlist"
                      onClick={() => update(removeItem(active, item.id))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
          <p className="text-[11px] text-muted-foreground">
            Playlists are saved on this device for this match. Exporting gives the clip list with
            its match moments — the video files themselves stay where you loaded them from.
            {sequenceEvents.length > 0 &&
              ` The selected sequence has ${sequenceEvents.length} events.`}
          </p>
        </>
      ) : (
        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
          No playlist yet. Name one above and press Create playlist.
        </p>
      )}
    </div>
  );
}
