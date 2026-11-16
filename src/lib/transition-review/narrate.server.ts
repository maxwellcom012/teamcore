// AI narration for the Counter-attacks & Transitions report. SERVER-ONLY.
// Receives only the computed breakdown and may only explain what it contains.
import { extractJsonObject } from "@/lib/tactical-report/json-repair";
import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";

export interface TransitionNarrative {
  headline: string;
  summary: string[];
  attacking: { title: string; evidence: string }[];
  defending: { title: string; evidence: string }[];
  individual: { playerName: string; note: string }[];
}

const SYSTEM = `You are the performance analyst of SHABANA FC writing the counter-attacks & transitions section of a match report for the head coach.
Analyse ONLY our team: (1) attacking transitions — possessions that started with a tagged regain (interception, tackle won, turnover won, save, claim): where we won the ball, how often it reached the final third, produced a shot or a goal, and the first action after winning it; (2) defensive transitions — possessions we lost: where, how, and what was tagged next (ball recovered, defensive action only, goal conceded, nothing tagged).
STRICT RULES:
- Use ONLY facts in the JSON. Never invent numbers, players or minutes. Null means "not tagged / not measurable".
- "fastAttacks" exist only where tagged timing is reliable; mention the unknown count when relevant. Never claim pressing intensity, PPDA or counter-pressing speed — the data has no timing for that.
- "Goal conceded after loss" means a conceded goal tagged before our next on-ball action — describe it as such.
- No recommendations or training advice. Diagnosis only.
- English, concise, coaching tone.
Respond with ONLY JSON:
{"headline": string, "summary": string[] (2-3 short paragraphs), "attacking": [{"title": string, "evidence": string}] (max 4, positives and negatives of our counter-attacks), "defending": [{"title": string, "evidence": string}] (max 4, problems/positives after losing the ball), "individual": [{"playerName": string, "note": string}] (max 5, only players listed)}`;

export async function narrateTransitionBreakdown(payload: unknown): Promise<TransitionNarrative> {
  let text = "";
  try {
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: SYSTEM,
      input: `Transition breakdown data:\n${JSON.stringify(payload)}`,
      max_output_tokens: 6000,
    });
    for (const item of res.output ?? []) {
      if (item.type === "message") for (const c of item.content) if (c.type === "output_text") text += c.text;
    }
  } catch (e) {
    if (e instanceof GatewayError) {
      if (e.httpStatus === 402) throw new Error("AI credits exhausted — top up workspace credits and try again.");
      if (e.httpStatus === 429) throw new Error("AI is busy — wait a moment and try again.");
      console.error("transition narrative", e.code, e.ids);
      throw new Error("AI analysis is unavailable right now.");
    }
    throw e;
  }
  const raw = extractJsonObject(text) as Partial<TransitionNarrative> | null;
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const items = (v: unknown) => arr<{ title: string; evidence: string }>(v).filter((p) => p && typeof p.title === "string").slice(0, 4);
  return {
    headline: typeof raw?.headline === "string" ? raw.headline : "Counter-attacks & transitions",
    summary: arr<string>(raw?.summary).filter((s) => typeof s === "string").slice(0, 3),
    attacking: items(raw?.attacking),
    defending: items(raw?.defending),
    individual: arr<{ playerName: string; note: string }>(raw?.individual).filter((p) => p && typeof p.note === "string").slice(0, 5),
  };
}
