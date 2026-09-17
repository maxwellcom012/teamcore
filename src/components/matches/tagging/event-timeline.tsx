import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, Search, Star, StickyNote, Play, VideoOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { EVENT_DEF_MAP, POSSESSION_PHASE_MAP } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { cn } from "@/lib/utils";

export interface TimelineEvent {
  id: string;
  event_type: string;
  outcome: string;
  minute: number;
  second: number;
  player_id: string | null;
  related_player_id: string | null;
  possession_id: string | null;
}

export interface TimelinePossession {
  id: string;
  team: string;
  phase: string;
  index: number;
}

export function EventTimeline({
  events,
  possessions,
  roster,
  onDelete,
  onJumpTo,
  hoveredId,
  selectedId,
  onHover,
  onSelect,
  bookmarkedIds,
  multiSelectedIds,
  notedIds,
  onToggleBookmark,
  onPlayClip,
  clipStatusOf,
  hiddenEventCount = 0,
  onShowAllEvents,
}: {
  events: TimelineEvent[];
  possessions: TimelinePossession[];
  roster: RosterPlayer[];
  onDelete: (id: string) => void;
  onJumpTo?: (minute: number, second: number) => void;
  hoveredId?: string | null;
  selectedId?: string | null;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string | null, opts?: { additive?: boolean }) => void;
  bookmarkedIds?: Set<string>;
  multiSelectedIds?: Set<string>;
  notedIds?: Set<string>;
  onToggleBookmark?: (id: string) => void;
  /** Play the synchronized video moment for this event. */
  onPlayClip?: (id: string) => void;
  /** "ready" enables playback; anything else shows an unavailable hint. */
  clipStatusOf?: (id: string) => string;
  /** Events hidden before the timeline search by workspace controls. */
  hiddenEventCount?: number;
  onShowAllEvents?: () => void;
}) {
  const [query, setQuery] = useState("");
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const possMap = useMemo(() => new Map(possessions.map((p) => [p.id, p])), [possessions]);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) => {
      const def = EVENT_DEF_MAP[ev.event_type];
      const player = ev.player_id ? rosterMap.get(ev.player_id) : null;
      const receiver = ev.related_player_id ? rosterMap.get(ev.related_player_id) : null;
      const min = String(ev.minute).padStart(2, "0");
      const sec = String(ev.second).padStart(2, "0");
      const hay = [
        def?.label ?? ev.event_type,
        ev.event_type,
        ev.outcome,
        player?.full_name ?? "",
        player?.jersey_number != null ? `#${player.jersey_number}` : "",
        receiver?.full_name ?? "",
        `${min}:${sec}`,
        min,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [events, rosterMap, query]);

  const groups = useMemo(() => {
    const out: { possId: string | null; events: TimelineEvent[] }[] = [];
    for (const ev of filtered) {
      const last = out[out.length - 1];
      if (last && last.possId === ev.possession_id) last.events.push(ev);
      else out.push({ possId: ev.possession_id, events: [ev] });
    }
    return out;
  }, [filtered]);

  // Scroll the selected event into view when it changes from the pitch.
  useEffect(() => {
    if (!selectedId) return;
    const el = rowRefs.current.get(selectedId);
    if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  return (
    <div className="flex h-full flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-card p-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by player, minute, or event…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 pl-7"
          />
        </div>
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {filtered.length}/{events.length} events
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {events.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-4 text-center text-xs text-muted-foreground">
            <span>
              {hiddenEventCount > 0
                ? `${hiddenEventCount} tagged events are hidden by workspace filters.`
                : "No events yet. Pick an event from the palette to start tagging."}
            </span>
            {hiddenEventCount > 0 && onShowAllEvents && (
              <button
                type="button"
                onClick={onShowAllEvents}
                className="font-medium text-primary underline underline-offset-2"
              >
                Show all events
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            No events match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="divide-y">
            {groups.map((g, gi) => {
              const p = g.possId ? possMap.get(g.possId) : null;
              const phase = p ? POSSESSION_PHASE_MAP[p.phase] : null;
              const color = phase?.color ?? "#666";
              return (
                <div key={gi} className="border-l-4 pl-2" style={{ borderLeftColor: color }}>
                  <div className="flex items-center gap-2 bg-muted/50 px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ background: color }}
                    />
                    {p ? (
                      <>
                        Poss #{p.index} · {p.team} · {phase?.label ?? p.phase}
                      </>
                    ) : (
                      <>Untracked possession</>
                    )}
                    <span className="ml-auto normal-case">{g.events.length} events</span>
                  </div>
                  <div className="divide-y">
                    {g.events.map((ev) => {
                      const def = EVENT_DEF_MAP[ev.event_type];
                      const player = ev.player_id ? rosterMap.get(ev.player_id) : null;
                      const receiver = ev.related_player_id
                        ? rosterMap.get(ev.related_player_id)
                        : null;
                      const isSelected = selectedId === ev.id;
                      const isHovered = hoveredId === ev.id;
                      const isMulti = multiSelectedIds?.has(ev.id) ?? false;
                      const isBookmarked = bookmarkedIds?.has(ev.id) ?? false;
                      const hasNote = notedIds?.has(ev.id) ?? false;
                      const isDim =
                        !!(hoveredId || selectedId) && !isSelected && !isHovered && !isMulti;
                      return (
                        <div
                          key={ev.id}
                          ref={(el) => {
                            if (el) rowRefs.current.set(ev.id, el);
                            else rowRefs.current.delete(ev.id);
                          }}
                          onMouseEnter={() => onHover?.(ev.id)}
                          onMouseLeave={() => onHover?.(null)}
                          onClick={(e) => onSelect?.(ev.id, { additive: e.ctrlKey || e.metaKey })}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 px-2 py-1 text-xs transition-colors",
                            isSelected
                              ? "bg-primary/10"
                              : isMulti
                                ? "bg-blue-500/10"
                                : isHovered
                                  ? "bg-muted"
                                  : "hover:bg-muted/40",
                            isDim && "opacity-40",
                          )}
                        >
                          <button
                            type="button"
                            title="Jump to"
                            onClick={(e) => {
                              e.stopPropagation();
                              onJumpTo?.(ev.minute, ev.second);
                            }}
                            className="font-mono tabular-nums text-muted-foreground hover:text-foreground"
                          >
                            {String(ev.minute).padStart(2, "0")}:
                            {String(ev.second).padStart(2, "0")}
                          </button>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${def?.colorClass ?? ""}`}
                          >
                            {def?.label ?? ev.event_type}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {player ? `${shortName(player.full_name)}` : "—"}
                            {receiver ? ` → ${shortName(receiver.full_name)}` : ""}
                          </span>
                          <span className="text-[10px] uppercase text-muted-foreground">
                            {ev.outcome}
                          </span>
                          {hasNote && <StickyNote className="h-3 w-3 text-blue-500" />}
                          {onPlayClip &&
                            (() => {
                              const st = clipStatusOf?.(ev.id) ?? "ready";
                              const ready = st === "ready";
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onPlayClip(ev.id);
                                  }}
                                  title={ready ? "Play clip" : "Video unavailable for this event"}
                                  className={cn(
                                    "rounded p-0.5",
                                    ready
                                      ? "text-muted-foreground hover:text-primary"
                                      : "text-muted-foreground/50",
                                  )}
                                >
                                  {ready ? (
                                    <Play className="h-3 w-3" />
                                  ) : (
                                    <VideoOff className="h-3 w-3" />
                                  )}
                                </button>
                              );
                            })()}
                          {onToggleBookmark && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleBookmark(ev.id);
                              }}
                              title="Bookmark"
                              className={cn(
                                "rounded p-0.5",
                                isBookmarked
                                  ? "text-yellow-500"
                                  : "text-muted-foreground hover:text-yellow-500",
                              )}
                            >
                              <Star
                                className="h-3 w-3"
                                fill={isBookmarked ? "currentColor" : "none"}
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(ev.id);
                            }}
                            className="rounded p-0.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                            title="Delete"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function shortName(full: string) {
  const parts = full.split(" ");
  return parts[parts.length - 1];
}
