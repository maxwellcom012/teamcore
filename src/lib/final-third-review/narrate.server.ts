// AI narration for the Final Third & Finishing report. SERVER-ONLY. Receives
// only the computed breakdown and may only explain what it contains.
import { extractJsonObject } from "@/lib/tactical-report/json-repair";
import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";

export interface FinalThirdNarrative {
  headline: string;
  summary: string[];
  strengths: { title: string; evidence: string }[];
  weaknesses: { title: string; evidence: string }[];
  goalStories: { shotId: string; story: string }[];
  individual: { playerName: string; note: string }[];
}

const SYSTEM = `You are the performance analyst of SHABANA FC writing the final third & finishing section of a match report for the head coach.
Analyse ONLY our team in attack: how our shots were created (origins), shot quality (xG, distance zones, high-quality chances), finishing (goals vs xG, on target), crosses, final-third passing and how often final-third / box entries became shots.
STRICT RULES:
- Use ONLY facts in the JSON. Never invent numbers, players or minutes. Null values mean "not tagged".
- "lastAction" is the last own action tagged before a shot — describe it as such, never as an assist unless the data says so.
- No recommendations or training advice. Diagnosis only: positives and negatives.
- English, concise, coaching tone.
Respond with ONLY JSON:
{"headline": string, "summary": string[] (2-3 short paragraphs), "strengths": [{"title": string, "evidence": string}] (max 4), "weaknesses": [{"title": string, "evidence": string}] (max 4), "goalStories": [{"shotId": string, "story": string}] (one per goal listed, 1-2 sentences), "individual": [{"playerName": string, "note": string}] (max 5, only players listed)}`;

export async function narrateFinalThirdBreakdown(payload: unknown): Promise<FinalThirdNarrative> {
  let text = "";
  try {
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: SYSTEM,
      input: `Final third breakdown data:\n${JSON.stringify(payload)}`,
      max_output_tokens: 6000,
    });
    for (const item of res.output ?? []) {
      if (item.type === "message") for (const c of item.content) if (c.type === "output_text") text += c.text;
    }
  } catch (e) {
    if (e instanceof GatewayError) {
      if (e.httpStatus === 402) throw new Error("AI credits exhausted — top up workspace credits and try again.");
      if (e.httpStatus === 429) throw new Error("AI is busy — wait a moment and try again.");
      console.error("final third narrative", e.code, e.ids);
      throw new Error("AI analysis is unavailable right now.");
    }
    throw e;
  }
  const raw = extractJsonObject(text) as Partial<FinalThirdNarrative> | null;
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const items = (v: unknown) => arr<{ title: string; evidence: string }>(v).filter((p) => p && typeof p.title === "string").slice(0, 4);
  return {
    headline: typeof raw?.headline === "string" ? raw.headline : "Final third & finishing",
    summary: arr<string>(raw?.summary).filter((s) => typeof s === "string").slice(0, 3),
    strengths: items(raw?.strengths),
    weaknesses: items(raw?.weaknesses),
    goalStories: arr<{ shotId: string; story: string }>(raw?.goalStories).filter((g) => g && typeof g.shotId === "string" && typeof g.story === "string"),
    individual: arr<{ playerName: string; note: string }>(raw?.individual).filter((p) => p && typeof p.note === "string").slice(0, 5),
  };
}
