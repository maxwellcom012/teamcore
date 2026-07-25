// Pure ranking helper. Given an array of numeric values and a direction,
// classifies each index as best / second / worst / mid / tie / null.
// Missing values (null / non-finite) are ranked `null`.
//
// Tie semantics: when multiple players share the top value they all get
// "best" and there is no distinct "second". Same rule at the bottom.

import type { StatisticCategory } from "@/lib/player-statistics";

export type ValueRank = "best" | "second" | "worst" | "mid" | null;

export function isLowerBetterMetric(
  category: StatisticCategory,
  id: string,
): boolean {
  if (category === "discipline") return true;
  if (id === "own_goals") return true;
  return false;
}

interface Entry {
  index: number;
  value: number;
}

export function rankValues(
  values: (number | null)[],
  lowerIsBetter: boolean,
): ValueRank[] {
  const entries: Entry[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    entries.push({ index: i, value: v });
  }

  const out: ValueRank[] = values.map((v) =>
    v == null || !Number.isFinite(v) ? null : "mid",
  );

  if (entries.length === 0) return out;

  // Sort best → worst
  entries.sort((a, b) =>
    lowerIsBetter ? a.value - b.value : b.value - a.value,
  );

  const bestVal = entries[0].value;
  const worstVal = entries[entries.length - 1].value;

  // All identical → every present cell is "best" (no distinct extremes).
  if (bestVal === worstVal) {
    for (const e of entries) out[e.index] = "best";
    return out;
  }

  // Mark best (all entries sharing bestVal).
  let i = 0;
  while (i < entries.length && entries[i].value === bestVal) {
    out[entries[i].index] = "best";
    i++;
  }

  // Mark worst (all entries sharing worstVal), from the tail.
  let j = entries.length - 1;
  while (j >= i && entries[j].value === worstVal) {
    out[entries[j].index] = "worst";
    j--;
  }

  // "second" only when we have a strict runner-up below the best tier.
  if (i < entries.length && entries[i].value !== worstVal) {
    const secondVal = entries[i].value;
    while (i <= j && entries[i].value === secondVal) {
      out[entries[i].index] = "second";
      i++;
    }
  }

  return out;
}
