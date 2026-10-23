import { readFileSync } from "node:fs";
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { LOSS_END_REASONS } from "@/lib/team-possession-loss/analysis";
import { analyseTeamTransitions } from "@/lib/team-transitions";
const id="927bbef4-957c-437a-b79e-40b8e890514b";
const matches=JSON.parse(readFileSync("/tmp/baseline/matches.json","utf8")).filter((m:any)=>m.id===id);
const events=JSON.parse(readFileSync("/tmp/baseline/events.json","utf8")).filter((e:any)=>e.match_id===id);
const b=buildSequenceDataset({matches,events} as any);
const lost=new Set(b.sequences.filter(s=>LOSS_END_REASONS.has(s.end_reason)).map(s=>s.id));
const rows=analyseTeamTransitions(b.sequences,events as any,1).defensive.rows;
const extra=rows.filter((r:any)=>!lost.has(r.sequenceId));
console.log("loss reasons",[...LOSS_END_REASONS]);
for(const r of extra){const s=b.sequences.find(x=>x.id===r.sequenceId);console.log(r.lossReason,s?.end_reason,s?.period,s?.events?.length)}
