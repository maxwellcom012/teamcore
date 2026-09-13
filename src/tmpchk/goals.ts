import { createClient } from "@supabase/supabase-js";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";
const sb = createClient(process.env['VITE_SUPABASE_URL']!, process.env['VITE_SUPABASE_PUBLISHABLE_KEY']!);
const rows: any[] = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb.from("match_events").select("id,match_id,player_id,side,minute,second,event_type,outcome").range(from, from + 999);
  if (error) throw error;
  rows.push(...(data ?? []));
  if ((data ?? []).length < 1000) break;
}
const { data: matches } = await sb.from("matches").select("id,opponent_name,status,score_own");
let total = 0, official = 0;
for (const m of matches ?? []) {
  const own = rows.filter((e) => e.match_id === m.id && e.side === "own" && isShotAttempt(e));
  const res = resolveShotAttempts(own);
  const goals = res.filter(isGoalEvent).length;
  total += goals;
  if (m.score_own != null) official += m.score_own;
  const flag = m.score_own != null && goals !== m.score_own ? "  <-- MISMATCH" : "";
  console.log(`${(m.opponent_name ?? "?").padEnd(22)} score=${m.score_own} shots=${res.length} goals=${goals}${flag}`);
}
console.log("TOTAL goals(events)=", total, " official sum=", official, " total events=", rows.length);
