import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMyTeamMatch, listMyTeamMatches } from "@/lib/player-team-match.functions";
import { listMyVideoSources } from "@/lib/my-analysis.functions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingRows } from "@/components/common/loading-state";
import {
  cuesForSource,
  filterCounts,
  matchesFilter,
  periodLabel,
  type CueFilter,
  type NavigatorCue,
} from "@/lib/player-team-match/cues";
import { MatchHeader } from "./team-video/match-header";
import { EventNavigator } from "./team-video/event-navigator";
import { TeamVideoPlayer } from "./team-video/team-video-player";
import { TeamShotMap, TeamStatsSummary } from "./team-video/team-summary";
import { cn } from "@/lib/utils";

export function MyTeamMatch() {
  const [selected, setSelected] = useState<string>();
  const [sourcePick, setSourcePick] = useState<string>();
  const [filter, setFilter] = useState<CueFilter>("all");
  const [cueKey, setCueKey] = useState<string>();
  const [seek, setSeek] = useState<{ ms: number; nonce: number } | null>(null);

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

  const source = sources.data?.find((s) => s.id === sourcePick) ?? sources.data?.[0];
  const allCues = useMemo(
    () => (source ? cuesForSource(report.data?.videoCues ?? [], source.id, source.duration_ms) : []),
    [report.data, source],
  );
  const visible = allCues.filter((c) => matchesFilter(c, filter));
  const current = allCues.find((c) => c.key === cueKey);
  const idx = visible.findIndex((c) => c.key === cueKey);

  const select = (c: NavigatorCue) => {
    setCueKey(c.key);
    setSeek({ ms: c.startMs, nonce: Date.now() });
  };
  const changeMatch = (id: string) => {
    setSelected(id);
    setSourcePick(undefined);
    setCueKey(undefined);
    setSeek(null);
    setFilter("all");
  };

  if (matches.isLoading) return <LoadingRows rows={4} />;
  if (matches.error)
    return <p role="alert" className="text-destructive">Your matches could not be loaded.</p>;
  if (!matches.data?.length)
    return <p className="text-sm text-muted-foreground">No matches are available to you yet.</p>;

  const picker = (
    <Select value={matchId} onValueChange={changeMatch}>
      <SelectTrigger className="w-full" aria-label="Choose match">
        <SelectValue placeholder="Select match" />
      </SelectTrigger>
      <SelectContent>
        {matches.data.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            {m.opponent_name} · {m.kickoff_at.slice(0, 10)} · {m.score_own ?? "–"}–{m.score_opponent ?? "–"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const headerMatch = report.data?.match ?? matches.data.find((m) => m.id === matchId);

  return (
    <section className="flex min-w-0 flex-col gap-5">
      {headerMatch ? <MatchHeader match={headerMatch}>{picker}</MatchHeader> : picker}

      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">Team video</h3>
        {sources.isLoading ? (
          <LoadingRows rows={3} />
        ) : sources.error ? (
          <p role="alert" className="text-sm text-destructive">Team videos could not be loaded.</p>
        ) : !sources.data?.length ? (
          <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
            No team video registered for this match.
          </p>
        ) : (
          <>
            {sources.data.length > 1 && (
              <div role="tablist" aria-label="Match video" className="flex gap-1 overflow-x-auto rounded-full border bg-card p-1 sm:self-start">
                {sources.data.map((s) => (
                  <button
                    key={s.id}
                    role="tab"
                    type="button"
                    aria-selected={s.id === source?.id}
                    onClick={() => {
                      setSourcePick(s.id);
                      setCueKey(undefined);
                      setSeek(null);
                    }}
                    className={cn(
                      "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium",
                      s.id === source?.id ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    {periodLabel(s.period, s.label)}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="sticky top-0 z-10 lg:static lg:col-span-3">
                <TeamVideoPlayer
                  key={source?.id}
                  src={source?.source_url ?? null}
                  seek={seek}
                  current={current}
                  onPrev={idx > 0 ? () => select(visible[idx - 1]) : undefined}
                  onNext={visible.length && idx < visible.length - 1 ? () => select(visible[idx + 1]) : undefined}
                />
              </div>
              <div className="flex max-h-[28rem] min-h-64 lg:col-span-2 lg:max-h-[32rem]">
                {report.isLoading ? (
                  <LoadingRows rows={6} />
                ) : report.error ? (
                  <p role="alert" className="text-sm text-destructive">Match events could not be loaded.</p>
                ) : (
                  <EventNavigator
                    cues={visible}
                    counts={filterCounts(allCues)}
                    filter={filter}
                    onFilter={setFilter}
                    selectedKey={cueKey}
                    onSelect={select}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {report.isLoading ? (
        <LoadingRows rows={4} />
      ) : report.error ? (
        <p role="alert" className="text-sm text-destructive">Team statistics could not be loaded.</p>
      ) : report.data ? (
        <div className="flex flex-col gap-4">
          <h3 className="text-base font-semibold">Team summary</h3>
          <TeamShotMap shots={report.data.shots} />
          <TeamStatsSummary statistics={report.data.statistics as never} />
        </div>
      ) : null}
    </section>
  );
}
