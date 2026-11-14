// AI narration for the Defensive Breakdown. SERVER-ONLY. Receives only the
// computed breakdown (never raw rows) and may only explain what it contains.
import { extractJsonObject } from "@/lib/tactical-report/json-repair";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3.6-flash";

export interface DefensiveNarrative {
  headline: string;
  summary: string[];
  mainProblems: { title: string; evidence: string }[];
  goalStories: { chanceId: string; story: string }[];
  individual: { playerName: string; note: string }[];
}

const SYSTEM = `You are the performance analyst of SHABANA FC writing the defensive section of a match report for the head coach.
Analyse ONLY our team. The opponent appears only as situations against us.
STRICT RULES:
- Use ONLY facts in the JSON. Never invent numbers, players, minutes or causes. Cause labels come from tagged events; if a chance has cause "untagged" say the trigger was not tagged.
- Explain WHY we conceded goals and chances: link set pieces, failed clearances/second balls, lost aerial duels, turnovers and timing windows.
- No recommendations or training advice. Diagnosis only.
- English, concise, coaching tone.
Respond with ONLY JSON:
{"headline": string, "summary": string[] (2-4 short paragraphs), "mainProblems": [{"title": string, "evidence": string}] (max 5, ordered by impact), "goalStories": [{"chanceId": string, "story": string}] (one per conceded goal, 2-3 sentences following the chain), "individual": [{"playerName": string, "note": string}] (max 5, only players listed in players)}`;

export async function narrateDefensiveBreakdown(payload: unknown): Promise<DefensiveNarrative> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("AI is not configured");
  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: { "Lovable-API-Key": apiKey, "Content-Type": "application/json", "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Defensive breakdown data:\n${JSON.stringify(payload)}` },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
      max_tokens: 6000,
    }),
  });
  if (!res.ok) {
    if (res.status === 402) throw new Error("AI credits exhausted — top up workspace credits and try again.");
    if (res.status === 429) throw new Error("AI is busy — wait a moment and try again.");
    throw new Error(`AI analysis failed (${res.status})`);
  }
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = extractJsonObject(json.choices?.[0]?.message?.content ?? "") as Partial<DefensiveNarrative> | null;
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    headline: typeof raw?.headline === "string" ? raw.headline : "Defensive breakdown",
    summary: arr<string>(raw?.summary).filter((s) => typeof s === "string").slice(0, 4),
    mainProblems: arr<{ title: string; evidence: string }>(raw?.mainProblems).filter((p) => p && typeof p.title === "string").slice(0, 5),
    goalStories: arr<{ chanceId: string; story: string }>(raw?.goalStories).filter((p) => p && typeof p.story === "string"),
    individual: arr<{ playerName: string; note: string }>(raw?.individual).filter((p) => p && typeof p.note === "string").slice(0, 5),
  };
}
