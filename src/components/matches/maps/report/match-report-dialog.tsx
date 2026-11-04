// Match Report builder — pick maps (whole categories or single event
// views), set the time scope, choose whether analysis tables and legends
// are printed, then generate a branded PDF. The maps are rendered
// off-screen through the real <MapStage> pipeline (see ReportCapture) so
// the PDF looks exactly like the app.

import { useEffect, useMemo, useRef, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { listMaps } from "../map-engine/map-registry";
import type { MapDefinition } from "../map-engine/map-types";
import { CATEGORY_GROUPS, groupMaps, mapIcon, sortMaps } from "../center/viz-catalogue";
import { buildStatBlocks } from "../center/viz-stats";
import type { VizMatchInfo } from "../center/viz-match-header";
import { applyWorkspace } from "@/components/matches/tagging/event-filters";
import { selectMapEvents } from "../map-engine/select-map-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { WorkspaceStoreApi } from "@/components/matches/tagging/workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { useClubBranding } from "@/hooks/use-club-branding";
import { fetchLogoDataUrl } from "@/lib/wellness-report-pdf";
import {
  downloadMatchReportPdf,
  type MatchReportPlayerPage,
  type MatchReportSection,
} from "@/lib/match-report-pdf";
import { ReportCapture, type CapturedMap } from "./report-capture";
import { PlayerCapture, type CapturedPlayer, type PlayerCaptureItem } from "./player-capture";
import {
  eventsOfPlayer,
  playerMatchRadarInput,
  playerStatGroups,
  successPct,
  summarizeMatchPlayers,
} from "@/lib/match-player-stats";
import { applyRadarTemplate, pickTemplateForPositions } from "@/lib/radar";
import { positionGroup } from "@/lib/player-comparison";
import { PLAYER_MINI_MAP_IDS, playerMiniMapDef } from "../players/player-mini-map";
import { summarizeGoalFace } from "@/lib/matches/goal-face-summary";
import { buildGoalFrame } from "@/lib/matches/goal-frame";
import { matchRating, RATING_BAND_LABEL } from "@/lib/player-ratings";

type TimeKey = "all" | "1h" | "2h" | "custom";

// Resolve theme paint in the browser; PDF colour fields cannot consume var().
function reportPaint(value: string): string {
  const probe = document.createElement("span");
  probe.style.color = value;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return value;
  ctx.fillStyle = resolved;
  ctx.fillRect(0, 0, 1, 1);
  const rgb = ctx.getImageData(0, 0, 1, 1).data;
  return `#${Array.from(rgb.slice(0, 3), (c) => c.toString(16).padStart(2, "0")).join("")}`;
}

interface TimeCfg {
  periods: string[];
  from: number | null;
  to: number | null;
  label: string;
}

const TIME_OPTIONS: Array<{ key: TimeKey; label: string }> = [
  { key: "all", label: "Entire Match" },
  { key: "1h", label: "First Half" },
  { key: "2h", label: "Second Half" },
  { key: "custom", label: "Custom Range" },
];

export interface MatchReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  match?: VizMatchInfo;
  /** Direction-normalized events (the same array the on-screen maps use). */
  events: OverlayEvent[];
  roster: RosterPlayer[];
  store: WorkspaceStoreApi;
  /** player_id → minutes played, from match participation. */
  minutes?: ReadonlyMap<string, number | null>;
}

export function MatchReportDialog({
  open,
  onOpenChange,
  match,
  events,
  roster,
  store,
  minutes,
}: MatchReportDialogProps) {
  const branding = useClubBranding();
  const maps = useMemo(() => sortMaps(listMaps()), []);
  const groups = useMemo(() => groupMaps(maps), [maps]);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [timeKey, setTimeKey] = useState<TimeKey>("all");
  const [customFrom, setCustomFrom] = useState("0");
  const [customTo, setCustomTo] = useState("90");
  const [includeStats, setIncludeStats] = useState(true);
  const [includeLegend, setIncludeLegend] = useState(true);
  const [phase, setPhase] = useState<"idle" | "capturing" | "capturing-players" | "building">(
    "idle",
  );
  const [selectedPlayers, setSelectedPlayers] = useState<ReadonlySet<string>>(new Set());
  const [playerMapId, setPlayerMapId] = useState<string>(PLAYER_MINI_MAP_IDS[0]);
  const [playerItems, setPlayerItems] = useState<PlayerCaptureItem[] | null>(null);
  const capturedMapsRef = useRef<CapturedMap[] | null>(null);
  const [captureItems, setCaptureItems] = useState<Array<{
    def: MapDefinition;
    events: OverlayEvent[];
  }> | null>(null);

  const timeCfg = useMemo<TimeCfg>(() => {
    if (timeKey === "1h")
      return { periods: ["first_half"], from: null, to: null, label: "First Half" };
    if (timeKey === "2h")
      return { periods: ["second_half"], from: null, to: null, label: "Second Half" };
    if (timeKey === "custom") {
      const from = Number.parseInt(customFrom, 10);
      const to = Number.parseInt(customTo, 10);
      const f = Number.isFinite(from) ? Math.max(0, from) : null;
      const t = Number.isFinite(to) ? Math.max(0, to) : null;
      return { periods: [], from: f, to: t, label: `Minutes ${f ?? 0}' – ${t ?? "∞"}'` };
    }
    return { periods: [], from: null, to: null, label: "Entire Match" };
  }, [timeKey, customFrom, customTo]);

  const customInvalid =
    timeKey === "custom" &&
    (timeCfg.from == null || timeCfg.to == null || timeCfg.from > timeCfg.to);

  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);

  // Events in the report's time scope, on top of the analyst's current
  // workspace filters (players / teams / outcomes stay respected).
  const scopedEvents = useMemo(() => {
    const state = {
      ...store.state,
      filters: {
        ...store.state.filters,
        periods: timeCfg.periods,
        minuteFrom: timeCfg.from,
        minuteTo: timeCfg.to,
      },
    };
    return applyWorkspace(events, state, rosterMap);
  }, [events, store.state, rosterMap, timeCfg]);

  const players = useMemo(
    () => summarizeMatchPlayers(scopedEvents, roster, minutes),
    [scopedEvents, roster, minutes],
  );

  const eventsForMap = useMemo(() => {
    const cache = new Map<string, OverlayEvent[]>();
    for (const def of maps) cache.set(def.id, selectMapEvents(scopedEvents, def));
    return cache;
  }, [maps, scopedEvents]);

  // Default selection: every map that has events in scope. Recomputed when
  // the dialog opens.
  useEffect(() => {
    if (!open) return;
    setSelected(
      new Set(maps.filter((d) => (eventsForMap.get(d.id)?.length ?? 0) > 0).map((d) => d.id)),
    );
    setPhase("idle");
    setCaptureItems(null);
    setPlayerItems(null);
    capturedMapsRef.current = null;
    setSelectedPlayers(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open only
  }, [open]);

  const toggleMap = (id: string, on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleGroup = (defs: MapDefinition[], on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const d of defs) {
        if (on) next.add(d.id);
        else next.delete(d.id);
      }
      return next;
    });
  };

  const selectedCount = selected.size;
  const busy = phase !== "idle";

  const onGenerate = () => {
    const items = maps
      .filter((d) => selected.has(d.id))
      .map((d) => ({ def: d, events: eventsForMap.get(d.id) ?? [] }));
    const nonEmpty = items.filter((i) => i.events.length > 0);
    if (!nonEmpty.length) {
      toast.error("No events match the selected maps and time scope.");
      return;
    }
    if (nonEmpty.length < items.length) {
      toast.info(`${items.length - nonEmpty.length} map(s) skipped — no events in scope.`);
    }
    setPhase("capturing");
    capturedMapsRef.current = null;
    setCaptureItems(nonEmpty);
  };

  const togglePlayer = (id: string, on: boolean) => {
    setSelectedPlayers((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const playerMapDef = playerMiniMapDef(playerMapId) ?? playerMiniMapDef(PLAYER_MINI_MAP_IDS[0]);

  const onCaptured = (captured: CapturedMap[]) => {
    setCaptureItems(null);
    if (!captured.length) {
      setPhase("idle");
      toast.error("Could not render the selected maps.");
      return;
    }
    capturedMapsRef.current = captured;

    const chosen = players.filter((p) => selectedPlayers.has(p.playerId));
    if (chosen.length > 0 && playerMapDef) {
      const items: PlayerCaptureItem[] = chosen.map((p) => {
        const radar = playerMatchRadarInput(p, players);
        const template = pickTemplateForPositions([positionGroup(p.position)]);
        const axisIds = applyRadarTemplate(radar, template).stats.map((s) => s.id);
        const evs = selectMapEvents(eventsOfPlayer(scopedEvents, p.playerId), playerMapDef);
        return { player: p, radar, axisIds, events: evs };
      });
      setPhase("capturing-players");
      setPlayerItems(items);
      return;
    }
    void buildPdf(captured, []);
  };

  const onPlayersCaptured = (captured: CapturedPlayer[]) => {
    setPlayerItems(null);
    void buildPdf(capturedMapsRef.current ?? [], captured);
  };

  const buildPdf = async (captured: CapturedMap[], capturedPlayers: CapturedPlayer[]) => {
    setPhase("building");
    try {
      const sections: MatchReportSection[] = captured.map((c) => ({
        title: c.def.title,
        categoryLabel:
          CATEGORY_GROUPS.find((g) => g.key === c.def.category)?.label ?? c.def.category,
        eventCount: c.events.length,
        image: { dataUrl: c.image.dataUrl, width: c.image.width, height: c.image.height },
        stats: includeStats ? buildStatBlocks(c.def.category, c.events, c.def.id, (id) => rosterMap.get(id)?.full_name) : [],
        legend: includeLegend
          ? (c.def.legend ?? []).map((it) => ({
              label: it.label,
              color: reportPaint(it.color),
              shape: it.shape,
              // Only category chips carry a count — informational glyphs
              // (density scale, arrow/dot key) would otherwise print the
              // map's total next to every chip.
              count: it.match ? c.events.filter(it.match).length : null,
            }))
          : [],
      }));

      const opponent = match?.opponent ?? "match";
      const date = match?.matchDate ? new Date(match.matchDate) : null;
      const dateLabel =
        date && !Number.isNaN(date.getTime())
          ? date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
          : "—";
      const hasScore = match?.goalsFor != null && match?.goalsAgainst != null;
      const slug = opponent
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const stamp =
        date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : "report";

      const playerPages: MatchReportPlayerPage[] = capturedPlayers.map((c) => ({
        name: c.player.name,
        jerseyNumber: c.player.jerseyNumber,
        position: c.player.position,
        minutes: c.player.minutes,
        eventCount: c.player.eventCount,
        rating: (() => {
          const r = matchRating(c.player.counts, c.player.minutes, c.player.position);
          return {
            value: r.rating,
            bandLabel: RATING_BAND_LABEL[r.band],
            note: r.lowMinutes
              ? "short cameo — indicative only"
              : r.minutesAssumed
                ? "minutes unknown — full match assumed"
                : null,
          };
        })(),
        groups: playerStatGroups(c.player.counts).map((g) => ({
          title: g.title,
          rows: g.rows.map((r) => ({
            label: r.label,
            attempted: r.attempted,
            successful: r.successful,
            pct: successPct(r),
          })),
        })),
        radarImage: c.radarImage,
        mapImage: c.mapImage,
        mapTitle: playerMapDef?.title ?? "Action map",
      }));

      const logoDataUrl = branding.logoUrl ? await fetchLogoDataUrl(branding.logoUrl) : null;
      await downloadMatchReportPdf(
        {
          matchTitle: match?.opponent ? `${branding.name} vs ${match.opponent}` : branding.name,
          dateLabel,
          competitionLabel: match?.competition ?? "—",
          venueLabel: [match?.venue, match?.homeAway].filter(Boolean).join(" · ") || "—",
          scoreLabel: hasScore ? `${match?.goalsFor} – ${match?.goalsAgainst}` : null,
          timeScopeLabel: timeCfg.label,
          totalEvents: scopedEvents.length,
          generatedLabel: new Date().toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }),
          filtersNote:
            store.activeFilterCount > 0
              ? `${store.activeFilterCount} workspace filter(s) active — applied to every map (time scope above overrides period/minute filters).`
              : null,
          fileName: `match-report-${slug}-${stamp}.pdf`,
          sections,
          playerPages,
          goalFace: summarizeGoalFace(scopedEvents),
          goalFrame: buildGoalFrame(scopedEvents),
        },
        { clubName: branding.name, theme: branding.theme, logoDataUrl },
      );
      toast.success("Match report downloaded.");
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast.error("Could not build the PDF report.");
    } finally {
      setPhase("idle");
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
        <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col gap-0 p-0">
          <DialogHeader className="shrink-0 border-b border-border/60 px-5 pb-3 pt-5">
            <DialogTitle className="flex items-center gap-2">
              <FileDown className="h-4 w-4" /> Match Report (PDF)
            </DialogTitle>
            <DialogDescription>
              Choose the maps and the time scope — the PDF prints the maps exactly as they appear in
              the app, with the club header on the first page.
            </DialogDescription>
          </DialogHeader>

          {/* Native overflow scroll — a custom ScrollArea here never showed
              a scrollbar, so categories below the fold were unreachable. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="space-y-5 px-5 py-4">
              {/* Time scope */}
              <section className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Time scope
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_OPTIONS.map((o) => (
                    <Button
                      key={o.key}
                      size="sm"
                      variant={timeKey === o.key ? "default" : "outline"}
                      className="h-7 text-xs"
                      onClick={() => setTimeKey(o.key)}
                    >
                      {o.label}
                    </Button>
                  ))}
                </div>
                {timeKey === "custom" && (
                  <div className="flex items-center gap-2 pt-1">
                    <Label className="text-xs text-muted-foreground">From</Label>
                    <Input
                      type="number"
                      min={0}
                      max={130}
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="h-8 w-20"
                    />
                    <Label className="text-xs text-muted-foreground">To</Label>
                    <Input
                      type="number"
                      min={0}
                      max={130}
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="h-8 w-20"
                    />
                    <span className="text-xs text-muted-foreground">minutes</span>
                  </div>
                )}
                {customInvalid && (
                  <p className="text-xs text-destructive">
                    Enter a valid minute range (from ≤ to).
                  </p>
                )}
              </section>

              <Separator />

              {/* Map selection by category */}
              <section className="space-y-4">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Maps in the report
                </Label>
                {groups.map((g) => {
                  const selInGroup = g.maps.filter((m) => selected.has(m.id)).length;
                  const allOn = selInGroup === g.maps.length;
                  const someOn = selInGroup > 0 && !allOn;
                  const GroupIcon = mapIcon(g.maps[0]!);
                  return (
                    <div key={g.key} className="rounded-lg border border-border/60">
                      <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-3 py-2">
                        <Checkbox
                          checked={someOn ? "indeterminate" : allOn}
                          onCheckedChange={(v) => toggleGroup(g.maps, v === true)}
                          aria-label={`Toggle all ${g.label} maps`}
                        />
                        <GroupIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-sm font-semibold">{g.label}</span>
                        <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                          {selInGroup}/{g.maps.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-1 p-2 sm:grid-cols-2">
                        {g.maps.map((m) => {
                          const count = eventsForMap.get(m.id)?.length ?? 0;
                          const Icon = mapIcon(m);
                          const id = `report-map-${m.id}`;
                          return (
                            <label
                              key={m.id}
                              htmlFor={id}
                              className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60 ${count === 0 ? "opacity-50" : ""}`}
                            >
                              <Checkbox
                                id={id}
                                checked={selected.has(m.id)}
                                disabled={count === 0}
                                onCheckedChange={(v) => toggleMap(m.id, v === true)}
                              />
                              <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 flex-1 truncate">{m.title}</span>
                              <span className="text-xs tabular-nums text-muted-foreground">
                                {count}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </section>

              <Separator />

              {/* Player pages */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Player pages
                  </Label>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {selectedPlayers.size}/{players.length} selected
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Each ticked player gets his own page: numbers, match radar and personal action
                  map.
                </p>
                {players.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No player actions in the current time scope.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => setSelectedPlayers(new Set(players.map((p) => p.playerId)))}
                      >
                        Select all
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => setSelectedPlayers(new Set())}
                      >
                        Clear
                      </Button>
                      <span className="ml-2 text-xs text-muted-foreground">Action map:</span>
                      {PLAYER_MINI_MAP_IDS.map((id) => {
                        const def = playerMiniMapDef(id);
                        if (!def) return null;
                        return (
                          <Button
                            key={id}
                            size="sm"
                            variant={playerMapId === id ? "default" : "outline"}
                            className="h-7 text-xs"
                            onClick={() => setPlayerMapId(id)}
                          >
                            {def.title}
                          </Button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-1 gap-1 rounded-lg border border-border/60 p-2 sm:grid-cols-2">
                      {players.map((p) => {
                        const id = `report-player-${p.playerId}`;
                        return (
                          <label
                            key={p.playerId}
                            htmlFor={id}
                            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60"
                          >
                            <Checkbox
                              id={id}
                              checked={selectedPlayers.has(p.playerId)}
                              onCheckedChange={(v) => togglePlayer(p.playerId, v === true)}
                            />
                            <span className="w-6 shrink-0 text-xs tabular-nums text-muted-foreground">
                              {p.jerseyNumber ?? "—"}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{p.name}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {p.eventCount}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>

              <Separator />

              {/* Options */}
              <section className="space-y-3">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Report content
                </Label>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm">Analysis tables</p>
                    <p className="text-xs text-muted-foreground">
                      The same numbers the Analysis Panel shows, next to each map.
                    </p>
                  </div>
                  <Switch checked={includeStats} onCheckedChange={setIncludeStats} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm">Legend with counts</p>
                    <p className="text-xs text-muted-foreground">
                      Color key and per-type totals under each map.
                    </p>
                  </div>
                  <Switch checked={includeLegend} onCheckedChange={setIncludeLegend} />
                </div>
                {store.activeFilterCount > 0 && (
                  <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    {store.activeFilterCount} workspace filter(s) are active and also apply to the
                    report; the time scope above overrides period/minute filters.
                  </p>
                )}
              </section>
            </div>
          </div>

          <DialogFooter className="shrink-0 flex-row items-center justify-between gap-2 border-t border-border/60 px-5 py-3 sm:justify-between">
            <span className="text-xs tabular-nums text-muted-foreground">
              {selectedCount} map(s) · {selectedPlayers.size} player page(s) · {scopedEvents.length}{" "}
              events in scope
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={onGenerate}
                disabled={busy || selectedCount === 0 || customInvalid}
              >
                {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                {phase === "capturing"
                  ? "Rendering maps…"
                  : phase === "capturing-players"
                    ? "Rendering players…"
                    : phase === "building"
                      ? "Building PDF…"
                      : "Generate PDF"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {captureItems && (
        <ReportCapture items={captureItems} roster={rosterMap} onDone={onCaptured} />
      )}
      {playerItems && playerItems.length > 0 && playerMapDef && (
        <PlayerCapture
          items={playerItems}
          mapDef={playerMapDef}
          roster={rosterMap}
          onDone={onPlayersCaptured}
        />
      )}
    </>
  );
}
