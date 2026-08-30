// Selection + bookmarks + notes panel. Multi-selection lives in the
// workspace store; this panel visualises the current selection and lets
// the analyst annotate individual events with client-only notes (no schema
// changes, stored under localStorage.SHABANA_FC_WS_<matchId>.notes).

import { useMemo, useState } from "react";
import { Play, Star, StickyNote, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { OverlayEvent } from "./event-selection";
import type { WorkspaceStoreApi } from "./workspace-store";
import { useClipPlayerOptional } from "@/components/matches/maps/video/clip-player-provider";
import { clipStatusMessage } from "@/lib/matches/video-clip";

export function SelectionPanel({
  store,
  events,
  roster,
  onJumpTo,
}: {
  store: WorkspaceStoreApi;
  events: OverlayEvent[];
  roster: RosterPlayer[];
  onJumpTo?: (id: string) => void;
}) {
  const { state, actions } = store;
  const rmap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const evMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);

  const sections = [
    { key: "selection", label: "Selection", ids: state.selection, clear: actions.clearSelection },
    { key: "bookmarks", label: "Bookmarks", ids: state.bookmarks, clear: actions.clearBookmarks },
    { key: "notes", label: "Notes", ids: Object.keys(state.notes), clear: () => {} },
  ];

  const [openNoteFor, setOpenNoteFor] = useState<string | null>(null);
  // Available only inside the Visualization Center; tagging keeps its own player.
  const clips = useClipPlayerOptional();

  return (
    <div className="flex flex-col gap-3 text-xs">
      {sections.map((sec) => (
        <div key={sec.key} className="rounded border bg-card/40 p-2">
          <div className="mb-2 flex items-center gap-2">
            <span className="font-semibold uppercase tracking-wide text-muted-foreground">
              {sec.label} ({sec.ids.length})
            </span>
            {sec.ids.length > 0 && sec.key !== "notes" && (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto h-6 px-2 text-[10px]"
                onClick={sec.clear}
              >
                Clear
              </Button>
            )}
          </div>
          {sec.ids.length === 0 ? (
            <p className="text-muted-foreground">
              {sec.key === "selection" &&
                "Ctrl/Cmd + click events on the pitch or timeline to multi-select."}
              {sec.key === "bookmarks" &&
                "Press B while an event is selected, or click the star in the timeline."}
              {sec.key === "notes" && "Open an event and write a note to remember why it matters."}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {sec.ids.map((id) => {
                const ev = evMap.get(id);
                if (!ev) return null;
                const def = EVENT_DEF_MAP[ev.event_type];
                const player = ev.player_id ? rmap.get(ev.player_id) : null;
                return (
                  <div key={id} className="rounded border bg-background px-2 py-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="font-mono tabular-nums text-muted-foreground hover:text-foreground"
                        onClick={() => onJumpTo?.(id)}
                      >
                        {String(ev.minute).padStart(2, "0")}:{String(ev.second).padStart(2, "0")}
                      </button>
                      <span
                        className={"rounded border px-1 text-[10px] " + (def?.colorClass ?? "")}
                      >
                        {def?.label ?? ev.event_type}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{player?.full_name ?? "—"}</span>
                      {clips && (
                        <button
                          type="button"
                          onClick={() => clips.openClip(ev)}
                          title={
                            clips.clipStatus(ev) === "ready"
                              ? "Play clip"
                              : clipStatusMessage(clips.clipStatus(ev))
                          }
                          className={
                            "rounded p-0.5 " +
                            (clips.clipStatus(ev) === "ready"
                              ? "text-emerald-500 hover:text-emerald-400"
                              : "text-muted-foreground/60 hover:text-muted-foreground")
                          }
                        >
                          <Play className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => actions.toggleBookmark(id)}
                        title="Bookmark"
                        className={
                          "rounded p-0.5 " +
                          (state.bookmarks.includes(id)
                            ? "text-yellow-500"
                            : "text-muted-foreground hover:text-yellow-500")
                        }
                      >
                        <Star
                          className="h-3 w-3"
                          fill={state.bookmarks.includes(id) ? "currentColor" : "none"}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenNoteFor(openNoteFor === id ? null : id)}
                        title="Note"
                        className={
                          "rounded p-0.5 " +
                          (state.notes[id]
                            ? "text-blue-500"
                            : "text-muted-foreground hover:text-blue-500")
                        }
                      >
                        <StickyNote className="h-3 w-3" />
                      </button>
                      {sec.key === "selection" && (
                        <button
                          type="button"
                          onClick={() => actions.toggleSelected(id)}
                          className="rounded p-0.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                          title="Remove from selection"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {openNoteFor === id && (
                      <Textarea
                        value={state.notes[id] ?? ""}
                        onChange={(e) => actions.setNote(id, e.target.value)}
                        placeholder="Write a quick note…"
                        rows={2}
                        className="mt-1 text-xs"
                      />
                    )}
                    {state.notes[id] && openNoteFor !== id && (
                      <p className="mt-1 whitespace-pre-wrap text-[10px] text-muted-foreground">
                        {state.notes[id]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
