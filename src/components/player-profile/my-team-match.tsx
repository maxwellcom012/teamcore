import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Play } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getMyTeamMatch, listMyTeamMatches } from "@/lib/player-team-match.functions";
import { listMyVideoSources } from "@/lib/my-analysis.functions";
import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";
import { ShotGlyph, type ShotGlyphOutcome } from "@/components/analysis/shot-glyph";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingRows } from "@/components/common/loading-state";

export function MyTeamMatch() {
  const [selected, setSelected] = useState<string>();
  const media = useRef(new Map<string, HTMLVideoElement>());
  const matches = useQuery({ queryKey: ["my-team-matches"], queryFn: () => listMyTeamMatches() });
  const matchId = selected ?? matches.data?.[0]?.id;
  const report = useQuery({
    queryKey: ["my-team-match", matchId],
    queryFn: () => getMyTeamMatch({ data: { matchId: matchId ?? "" } }),
    enabled: Boolean(matchId),
  });
  const sources = useQuery({
    queryKey: ["my-video-sources", matchId],
    queryFn: () => listMyVideoSources({ data: { matchId: matchId ?? "" } }),
    enabled: Boolean(matchId),
  });
  if (matches.isLoading) return <LoadingRows rows={3} />;
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <Select value={matchId} onValueChange={setSelected}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select match" />
        </SelectTrigger>
        <SelectContent>
          {matches.data?.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.opponent_name} · {m.kickoff_at.slice(0, 10)} · {m.score_own ?? "—"}–
              {m.score_opponent ?? "—"}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {(matches.error || report.error || sources.error) && (
        <p role="alert" className="text-destructive">
          Match information could not be loaded.
        </p>
      )}
      {report.data && (
        <>
          <h2 className="text-lg font-semibold">
            Team · {report.data.match.score_own ?? "—"}–{report.data.match.score_opponent ?? "—"}
          </h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.values(report.data.statistics).map((s) => (
              <div key={s.id} className="border-b py-2">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {s.raw == null ? "—" : Number(s.raw.toFixed(2))}
                  {s.unit === "%" ? "%" : ""}
                </dd>
              </div>
            ))}
          </dl>
          <h3 className="font-semibold">Team shot map</h3>
          <svg
            viewBox="-3 -3 156 106"
            className="aspect-[3/2] w-full bg-pitch-surface"
            aria-label="Team shot map"
          >
            <MapPitch />
            {report.data.shots.map((s, i) =>
              s.x != null && s.y != null ? (
                <ShotGlyph
                  key={i}
                  x={s.x * 1.5}
                  y={s.y}
                  radius={1.5}
                  outcome={(s.result ?? "unknown") as ShotGlyphOutcome}
                />
              ) : null,
            )}
          </svg>
        </>
      )}
      <h3 className="font-semibold">Complete team videos</h3>
      {sources.data?.map((s) => (
        <div key={s.id} className="min-w-0">
          <h4 className="mb-2 text-sm">{s.label || s.period.replace(/_/g, " ")}</h4>
          {s.source_url ? (
            <video
              key={`${matchId}-${s.id}`}
              ref={(element) => {
                if (element) media.current.set(s.id, element);
                else media.current.delete(s.id);
              }}
              className="aspect-video w-full bg-background"
              src={s.source_url}
              controls
              preload="metadata"
              playsInline
            />
          ) : (
            <p className="text-sm text-muted-foreground">Video unavailable on this device.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {report.data?.videoCues
              .filter(
                (c) =>
                  c.sourceId === s.id &&
                  c.startMs != null &&
                  (s.duration_ms == null || c.startMs < s.duration_ms),
              )
              .map((c, i) => (
                <Button
                  key={i}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const video = media.current.get(s.id);
                    if (!video || c.startMs == null) return;
                    video.currentTime = c.startMs / 1000;
                    void video.play().catch(() => undefined);
                  }}
                >
                  <Play className="mr-1 size-3" />
                  {c.type.replace(/_/g, " ")} · {Math.floor((c.startMs ?? 0) / 60000)}:
                  {String(Math.floor((c.startMs ?? 0) / 1000) % 60).padStart(2, "0")}
                </Button>
              ))}
          </div>
        </div>
      ))}
      {sources.isSuccess && sources.data.length === 0 && (
        <p className="text-sm text-muted-foreground">No team video registered for this match.</p>
      )}
      {matches.isSuccess && matches.data.length === 0 && (
        <p className="text-sm text-muted-foreground">No authorized matches.</p>
      )}
    </section>
  );
}
