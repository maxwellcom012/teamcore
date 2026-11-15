// AI narration for the Build-up & Progression report. SERVER-ONLY. Receives
// only the computed breakdown and may only explain what it contains.
import { extractJsonObject } from "@/lib/tactical-report/json-repair";
import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";

export interface BuildupNarrative {
  headline: string;
  summary: string[];
  strengths: { title: string; evidence: string }[];
  weaknesses: { title: string; evidence: string }[];
  individual: { playerName: string; note: string }[];
}

const SYSTEM = `You are the performance analyst of SHABANA FC writing the build-up & progression section of a match report for the head coach.
Analyse ONLY our team in possession: goal kicks, playing out from the back, losses in our first two thirds, progressive passes/carries and how we enter the final third (left/centre/right).
STRICT RULES:
- Use ONLY facts in the JSON. Never invent numbers, players or minutes. Null values mean "not tagged".
- No recommendations or training advice. Diagnosis only: positives and negatives.
- English, concise, coaching tone.
Respond with ONLY JSON:
{"headline": string, "summary": string[] (2-3 short paragraphs), "strengths": [{"title": string, "evidence": string}] (max 4), "weaknesses": [{"title": string, "evidence": string}] (max 4), "individual": [{"playerName": string, "note": string}] (max 5, only players listed)}`;

export async function narrateBuildupBreakdown(payload: unknown): Promise<BuildupNarrative> {
  let text = "";
  try {
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: SYSTEM,
      input: `Build-up breakdown data:\n${JSON.stringify(payload)}`,
      max_output_tokens: 5000,
    });
    for (const item of res.output ?? []) {
      if (item.type === "message") for (const c of item.content) if (c.type === "output_text") text += c.text;
    }
  } catch (e) {
    if (e instanceof GatewayError) {
      if (e.httpStatus === 402) throw new Error("AI credits exhausted — top up workspace credits and try again.");
      if (e.httpStatus === 429) throw new Error("AI is busy — wait a moment and try again.");
      console.error("buildup narrative", e.code, e.ids);
      throw new Error("AI analysis is unavailable right now.");
    }
    throw e;
  }
  const raw = extractJsonObject(text) as Partial<BuildupNarrative> | null;
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const items = (v: unknown) => arr<{ title: string; evidence: string }>(v).filter((p) => p && typeof p.title === "string").slice(0, 4);
  return {
    headline: typeof raw?.headline === "string" ? raw.headline : "Build-up & progression",
    summary: arr<string>(raw?.summary).filter((s) => typeof s === "string").slice(0, 3),
    strengths: items(raw?.strengths),
    weaknesses: items(raw?.weaknesses),
    individual: arr<{ playerName: string; note: string }>(raw?.individual).filter((p) => p && typeof p.note === "string").slice(0, 5),
  };
}
