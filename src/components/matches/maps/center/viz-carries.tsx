// Match-level carries map under the Dribbles map. Uses the canonical
// buildCarryPaths() and the Team Profile CarriesMap over the exact
// own-team dribbles the pitch draws (already oriented: we attack right).

import { useMemo } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { buildCarryPaths } from "@/lib/team-attacking/analysis";
import { CarriesMap } from "@/components/team-attacking/carries-map";

export function VizCarries({
  events,
  roster,
}: {
  events: OverlayEvent[];
  roster: Map<string, { full_name: string; jersey_number: number | null }>;
}) {
  const paths = useMemo(
    () =>
      buildCarryPaths(events.filter((e) => e.side !== "opponent" && e.event_type === "dribble") as never).paths,
    [events],
  );
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <h3 className="mb-1 text-sm font-semibold">Carries & dribble runs</h3>
      <p className="mb-3 text-xs text-muted-foreground">
        Each run drawn from where it started to where it ended — only dribbles with both points tagged.
      </p>
      <CarriesMap paths={paths} roster={roster} />
    </section>
  );
}
