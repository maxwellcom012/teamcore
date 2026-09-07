import { readFileSync } from "node:fs";
import { reconstructSequences, summarizeSequences, type SequenceInputEvent } from "@/lib/sequences";

const events = JSON.parse(readFileSync("/tmp/seq/events.json", "utf8")) as SequenceInputEvent[];
const matches = JSON.parse(readFileSync("/tmp/seq/matches.json", "utf8")) as Array<{
  id: string;
  dir: Record<string, string> | null;
}>;
const dirFor = (v: string | undefined) => (v === "left" ? "ttb" : "btt") as "btt" | "ttb";

const byMatch = new Map<string, SequenceInputEvent[]>();
for (const e of events) {
  const k = e.match_id ?? "unknown";
  (byMatch.get(k) ?? byMatch.set(k, []).get(k)!).push(e);
}

const all = [];
for (const [matchId, list] of byMatch) {
  const m = matches.find((x) => x.id === matchId);
  const orientation = {
    firstHalf: dirFor(m?.dir?.["first_half"]),
    secondHalf: dirFor(m?.dir?.["second_half"] ?? (m?.dir?.["first_half"] === "left" ? "right" : "left")),
  };
  const { sequences } = reconstructSequences({ events: list, orientation });
  all.push(...sequences);
}

const s = summarizeSequences(all);
console.log(JSON.stringify({ events: events.length, matches: byMatch.size, ...s }, null, 2));
const endReasons: Record<string, number> = {};
const startReasons: Record<string, number> = {};
for (const q of all) {
  endReasons[q.end_reason] = (endReasons[q.end_reason] ?? 0) + 1;
  startReasons[q.start_reason] = (startReasons[q.start_reason] ?? 0) + 1;
}
console.log(JSON.stringify({ startReasons, endReasons, fastAttackUnavailable: all.filter((x) => x.fast_attack === null).length }, null, 2));
