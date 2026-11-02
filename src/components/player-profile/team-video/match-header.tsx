interface HeaderMatch {
  opponent_name: string | null;
  kickoff_at: string;
  score_own: number | null;
  score_opponent: number | null;
  competition_name?: string | null;
  competition_type?: string | null;
  venue_type?: string | null;
}

export function MatchHeader({ match, children }: { match: HeaderMatch; children?: React.ReactNode }) {
  const date = new Date(match.kickoff_at);
  const meta = [
    match.competition_name || match.competition_type?.replace(/_/g, " "),
    match.venue_type ? match.venue_type[0].toUpperCase() + match.venue_type.slice(1) : null,
    Number.isNaN(date.getTime())
      ? null
      : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
  ].filter(Boolean);
  return (
    <header className="flex flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{meta.join(" · ")}</p>
        <h2 className="mt-1 flex flex-wrap items-baseline gap-x-3 text-xl font-bold">
          <span>Our team</span>
          <span className="tabular-nums text-primary">
            {match.score_own ?? "–"} : {match.score_opponent ?? "–"}
          </span>
          <span className="truncate">{match.opponent_name ?? "Opponent"}</span>
        </h2>
      </div>
      <div className="w-full sm:w-72">{children}</div>
    </header>
  );
}
