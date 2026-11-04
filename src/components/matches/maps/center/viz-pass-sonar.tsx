// Match-level Pass Sonar under the Pass Map. Uses the canonical
// buildZoneSonar() and the Team Profile sonar component, over the exact
// own-team passes the pitch draws (already oriented: we attack right).

import { useMemo } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { buildZoneSonar } from "@/lib/team-passing";
import { isPassEvent } from "@/lib/matches/action-taxonomy";
import { PassSonarMap } from "@/components/team-passing/pass-sonar-map";

export function VizPassSonar({ events }: { events: OverlayEvent[] }) {
  const sonar = useMemo(
    () => buildZoneSonar(events.filter((e) => e.side !== "opponent" && isPassEvent(e))),
    [events],
  );
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm">
      <h3 className="mb-1 text-sm font-semibold">Pass Sonars</h3>
      <p className="mb-3 text-xs text-muted-foreground">
        Direction of passes from each zone — wedge length is how often, colour is completion.
      </p>
      <PassSonarMap sonar={sonar} />
    </section>
  );
}
