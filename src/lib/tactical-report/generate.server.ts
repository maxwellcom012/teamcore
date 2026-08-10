// AI Tactical Match Report — Lovable AI Gateway call. SERVER-ONLY.
//
// Sends the MatchAnalysisSummary (the only AI input) to the gateway and
// returns a validated TacticalReport. Never receives raw events, never
// touches the database.

import type { MatchAnalysisSummary } from "./summary";
import {
  TACTICAL_MAPS,
  TACTICAL_SECTION_IDS,
  normalizeTacticalReport,
  type TacticalReport,
} from "./report-types";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

const SYSTEM_PROMPT = `You are a professional football tactical analyst writing a concise post-match tactical report for the coaching staff of SHABANA FC.

STRICT RULES:
- Use ONLY the numbers, findings, profiles and insights present in the provided JSON summary. Never invent statistics, player names, or reasons.
- If goals were conceded, explain why ONLY using available defensive/transition data. If the data does not support a reason, say the data is inconclusive.
- If a theme has little or no data, say so in one short sentence — do not fabricate.
- Tone: professional, direct, coaching-focused. No filler, no hype.
- Length: the whole report must fit 2–3 printed pages. Keep paragraphs tight (2–4 sentences each).
- Key players: at most 3 top performers and 3 underperformers, each with a one-line data-backed reason. Do NOT analyse any other players.
- Recommendations: at most 5, each practical and tied to a specific statistic from the summary. Never generic.
- Team patterns: only recurring patterns explicitly supported by the findings and metrics provided.
- Visual support: for each section you may select up to 3 visualizations from the allowed map id list. For each, write a 1–2 sentence explanation of what the coach should look at. Never reference a map id outside the allowed list.

OUTPUT: Respond with ONLY valid JSON matching this exact shape:
{
  "title": string,
  "sections": [
    {
      "id": one of ${JSON.stringify(TACTICAL_SECTION_IDS)},
      "title": string,
      "paragraphs": string[] (max 4),
      "bullets": string[] (max 8),
      "visualizations": [{ "mapId": string, "explanation": string }] (max 3)
    }
  ]
}
Include ALL 8 section ids exactly once: ${TACTICAL_SECTION_IDS.join(", ")}.

Allowed visualization mapIds:
${TACTICAL_MAPS.map((m) => `- ${m.id} (${m.label})`).join("\n")}`;

function extractJson(content: string): unknown {
  // Tolerate code fences or leading/trailing prose around the JSON object.
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  const text = fenced ? fenced[1] : content;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("AI returned no JSON object");
  }
  return JSON.parse(text.slice(start, end + 1));
}

export async function generateTacticalReportWithAI(
  summary: MatchAnalysisSummary,
): Promise<TacticalReport> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("AI gateway key is not configured");

  const userPrompt = `Here is the structured Match Analysis Summary (the only data you may use):\n\n${JSON.stringify(summary)}`;

  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: {
      "Lovable-API-Key": apiKey,
      "Content-Type": "application/json",
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 6000,
    }),
  });

  if (!res.ok) {
    if (res.status === 402) {
      throw new Error("AI credits exhausted — top up your workspace credits and try again.");
    }
    if (res.status === 429) {
      throw new Error("AI rate limit reached — wait a moment and try again.");
    }
    const body = await res.text().catch(() => "");
    throw new Error(`AI gateway error (${res.status})${body ? `: ${body.slice(0, 200)}` : ""}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI returned an empty response");

  const raw = extractJson(content);
  return normalizeTacticalReport(raw, new Date().toISOString());
}
