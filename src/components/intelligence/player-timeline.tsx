import { Bandage, Dumbbell, HeartPulse, Activity, Flag } from "lucide-react";
import type { PlayerTimelineEvent } from "@/lib/intelligence.functions";

const ICONS: Record<PlayerTimelineEvent["type"], typeof Bandage> = {
  injury_opened: Bandage,
  injury_closed: Bandage,
  corrective_started: Dumbbell,
  corrective_completed: Dumbbell,
  wellness_red_flag: HeartPulse,
  rtp_status: Flag,
  load_spike: Activity,
};

const TONES: Record<PlayerTimelineEvent["type"], string> = {
  injury_opened: "text-red-600 border-red-500/40",
  injury_closed: "text-emerald-600 border-emerald-500/40",
  corrective_started: "text-primary border-primary/40",
  corrective_completed: "text-emerald-600 border-emerald-500/40",
  wellness_red_flag: "text-amber-600 border-amber-500/40",
  rtp_status: "text-sky-600 border-sky-500/40",
  load_spike: "text-amber-600 border-amber-500/40",
};

export function PlayerTimeline({ events }: { events: PlayerTimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No timeline events available for this player.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {events.map((e, i) => {
        const Icon = ICONS[e.type];
        return (
          <li
            key={`${e.type}-${e.at}-${i}`}
            className={`flex items-start gap-3 rounded-md border-l-2 bg-card/40 px-3 py-2 ${TONES[e.type]}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-foreground">{e.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {e.at.slice(0, 10)}
                </span>
              </div>
              {e.detail && (
                <p className="mt-0.5 text-xs text-muted-foreground">{e.detail}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
