// Fixed catalog of tactical actions recognized in a Time Breakdown Excel.
// action_key is stable + snake_case; action_label is what's shown in the UI.
// category drives color grouping and the summary sheet's Category column.

export type ActionCategory = "attacking" | "defending";

export interface ActionDef {
  key: string;
  label: string;
  category: ActionCategory;
}

export const ACTION_CATALOG: ActionDef[] = [
  { key: "build_up", label: "Build up", category: "attacking" },
  { key: "high_build_up", label: "High Build-up", category: "attacking" },
  { key: "counter_attack", label: "Counter attack", category: "attacking" },

  { key: "high_pressing", label: "High Pressing", category: "defending" },
  { key: "pressing", label: "Pressing", category: "defending" },
  { key: "low_block", label: "Low block", category: "defending" },
  { key: "second_ball_oop", label: "Second ball (OOP)", category: "defending" },
  { key: "transition_to_defence", label: "Transition to Defence", category: "defending" },
];

const NORMALIZED = new Map<string, ActionDef>();
for (const a of ACTION_CATALOG) {
  NORMALIZED.set(normalize(a.label), a);
  NORMALIZED.set(a.key, a);
}
// Aliases
NORMALIZED.set(normalize("High Build up"), NORMALIZED.get(normalize("High Build-up"))!);
NORMALIZED.set(normalize("Second Ball OOP"), NORMALIZED.get(normalize("Second ball (OOP)"))!);
NORMALIZED.set(normalize("Second ball"), NORMALIZED.get(normalize("Second ball (OOP)"))!);
NORMALIZED.set(normalize("Transition to Defense"), NORMALIZED.get(normalize("Transition to Defence"))!);
NORMALIZED.set(normalize("Low Block"), NORMALIZED.get(normalize("Low block"))!);

function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s\-_()]+/g, "").trim();
}

export function matchAction(name: string): ActionDef | undefined {
  return NORMALIZED.get(normalize(name));
}

export function categoryColor(cat: ActionCategory): string {
  return cat === "attacking" ? "hsl(217 91% 60%)" : "hsl(0 84% 60%)";
}
