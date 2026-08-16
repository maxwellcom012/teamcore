// Attacking / Defensive Channel Maps — the five lanes drawn on the pitch with
// counts, share of play, danger markers and success rates per lane.

import { CHANNEL_LABELS, CHANNELS } from "@/lib/live-analysis/taxonomy";
import { PitchSurface } from "@/components/live-analysis/pitch-surface";
import { LiveMapCard } from "./live-map-card";
import { dangerScore, topChannel, type ChannelCell } from "@/lib/live-analysis/map-data";

function heat(share: number | null, hostile: boolean): string {
  const s = share ?? 0;
  const a = Math.min(0.62, 0.08 + (s / 100) * 1.1);
  return hostile ? `rgba(239,68,68,${a})` : `rgba(52,211,153,${a})`;
}

function ChannelPitch({ cells, hostile }: { cells: ChannelCell[]; hostile: boolean }) {
  return (
    <PitchSurface showChannels={false} className="aspect-[3/2]">
      {cells.map((c, i) => (
        <div
          key={c.channel}
          className="absolute left-0 w-full border-t border-white/25 first:border-t-0"
          style={{ top: `${i * 20}%`, height: "20%", backgroundColor: heat(c.share, hostile) }}
        >
          <div className="flex h-full items-center justify-between px-2 text-white">
            <span className="text-[9px] font-semibold uppercase tracking-wide opacity-80">
              {CHANNEL_LABELS[c.channel]}
            </span>
            <span className="flex items-center gap-2 text-[10px] tabular-nums">
              <b className="text-sm">{c.entries}</b>
              <span className="opacity-85">{c.share == null ? "—" : `${c.share}%`}</span>
              <span className="opacity-85">box {c.boxEntries}</span>
              <span className="opacity-85">
                {c.shots}s / {c.goals}g
              </span>
            </span>
          </div>
        </div>
      ))}
    </PitchSurface>
  );
}

function ChannelTable({ cells, hostile }: { cells: ChannelCell[]; hostile: boolean }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <table className="w-full text-[11px]">
        <thead className="bg-muted/60">
          <tr>
            <th className="p-1 text-left font-semibold">Channel</th>
            <th className="p-1 text-right font-semibold">{hostile ? "Attacks" : "Attacks"}</th>
            <th className="p-1 text-right font-semibold">Share</th>
            <th className="p-1 text-right font-semibold">Box</th>
            <th className="p-1 text-right font-semibold">Chances</th>
            <th className="p-1 text-right font-semibold">Shots</th>
            <th className="p-1 text-right font-semibold">Goals</th>
            <th className="p-1 text-right font-semibold">{hostile ? "Stopped %" : "Success %"}</th>
          </tr>
        </thead>
        <tbody>
          {cells.map((c) => (
            <tr key={c.channel} className="border-t">
              <td className="p-1">{CHANNEL_LABELS[c.channel]}</td>
              <td className="p-1 text-right tabular-nums">{c.entries}</td>
              <td className="p-1 text-right tabular-nums">
                {c.share == null ? "—" : `${c.share}%`}
              </td>
              <td className="p-1 text-right tabular-nums">{c.boxEntries}</td>
              <td className="p-1 text-right tabular-nums">{c.chances}</td>
              <td className="p-1 text-right tabular-nums">{c.shots}</td>
              <td className="p-1 text-right tabular-nums">{c.goals}</td>
              <td className="p-1 text-right tabular-nums">
                {c.entries ? `${Math.round((c.successful / c.entries) * 100)}%` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AttackingChannelMap({ cells }: { cells: ChannelCell[] }) {
  const total = cells.reduce((s, c) => s + c.entries, 0);
  const dominant = topChannel(cells, (c) => c.entries);
  const mostDangerous = topChannel(cells, dangerScore);
  return (
    <LiveMapCard
      title="Attacking Channel Map"
      explanation="Where we attacked. Lane shading = share of our attacks; numbers show box entries, shots and goals per lane."
      kpis={[
        { label: "Attacks", value: total },
        { label: "Dominant lane", value: dominant ? CHANNEL_LABELS[dominant.channel] : "—" },
        {
          label: "Most dangerous",
          value: mostDangerous ? CHANNEL_LABELS[mostDangerous.channel] : "—",
        },
        { label: "Box entries", value: cells.reduce((s, c) => s + c.boxEntries, 0) },
      ]}
      legend={[
        { label: "Higher share of our attacks", color: "rgba(52,211,153,0.6)" },
        { label: "Low usage", color: "rgba(52,211,153,0.15)" },
      ]}
      footer={<ChannelTable cells={cells} hostile={false} />}
    >
      <ChannelPitch cells={cells} hostile={false} />
    </LiveMapCard>
  );
}

export function DefensiveChannelMap({ cells }: { cells: ChannelCell[] }) {
  const total = cells.reduce((s, c) => s + c.entries, 0);
  const worst = topChannel(cells, dangerScore) ?? topChannel(cells, (c) => c.entries);
  const stops = cells.reduce((s, c) => s + c.successful, 0);
  return (
    <LiveMapCard
      title="Defensive Channel Map"
      explanation="Where the opponent attacked us. Red intensity = share of attacks against us in that lane."
      kpis={[
        { label: "Attacks against", value: total },
        { label: "Problem lane", value: worst ? CHANNEL_LABELS[worst.channel] : "—" },
        { label: "Stops / regains", value: stops },
        { label: "Goals conceded", value: cells.reduce((s, c) => s + c.goals, 0) },
      ]}
      legend={[
        { label: "Higher share of attacks against us", color: "rgba(239,68,68,0.6)" },
        { label: "Rarely attacked", color: "rgba(239,68,68,0.15)" },
      ]}
      footer={<ChannelTable cells={cells} hostile />}
    >
      <ChannelPitch cells={cells} hostile />
    </LiveMapCard>
  );
}

export { CHANNELS };
