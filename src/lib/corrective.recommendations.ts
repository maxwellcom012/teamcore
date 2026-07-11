// Client-safe recommendation heuristics for corrective programs.
// Advisory only — never mutates data.

const SYNONYMS: Record<string, string[]> = {
  hamstring: ["hamstring", "biceps femoris", "posterior thigh"],
  quadriceps: ["quadriceps", "quad", "anterior thigh"],
  groin: ["groin", "adductor"],
  calf: ["calf", "gastrocnemius", "soleus", "achilles"],
  ankle: ["ankle", "sprain"],
  knee: ["knee", "acl", "mcl", "meniscus", "patellar"],
  hip: ["hip", "flexor"],
  back: ["back", "lumbar", "spine"],
  shoulder: ["shoulder", "rotator cuff"],
  concussion: ["concussion", "head"],
};

export function synonymsFor(term: string | null | undefined): string[] {
  if (!term) return [];
  const t = term.toLowerCase().trim();
  const out = new Set<string>([t]);
  for (const [k, v] of Object.entries(SYNONYMS)) {
    if (t.includes(k) || v.some((s) => t.includes(s))) {
      out.add(k);
      v.forEach((s) => out.add(s));
    }
  }
  return Array.from(out);
}

export function severityToLevel(
  severity: string | null | undefined,
): "beginner" | "intermediate" | "advanced" {
  const s = (severity ?? "").toLowerCase();
  if (s === "severe" || s === "season_ending") return "advanced";
  if (s === "moderate") return "intermediate";
  return "beginner";
}
