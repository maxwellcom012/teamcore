// Pure ranking helper for team comparison cells. Tie-aware: multiple teams
// sharing the top value all get "best" with no distinct runner-up.

export type TeamValueRank = "best" | "second" | "worst" | "mid" | null;

interface Entry {
  index: number;
  value: number;
}

export function rankTeamValues(
  values: (number | null)[],
  lowerIsBetter: boolean,
): TeamValueRank[] {
  const entries: Entry[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    entries.push({ index: i, value: v });
  }

  const out: TeamValueRank[] = values.map((v) =>
    v == null || !Number.isFinite(v) ? null : "mid",
  );
  if (entries.length === 0) return out;

  entries.sort((a, b) =>
    lowerIsBetter ? a.value - b.value : b.value - a.value,
  );

  const bestVal = entries[0].value;
  const worstVal = entries[entries.length - 1].value;

  if (bestVal === worstVal) {
    for (const e of entries) out[e.index] = "best";
    return out;
  }

  let i = 0;
  while (i < entries.length && entries[i].value === bestVal) {
    out[entries[i].index] = "best";
    i++;
  }
  let j = entries.length - 1;
  while (j >= i && entries[j].value === worstVal) {
    out[entries[j].index] = "worst";
    j--;
  }
  if (i < entries.length && entries[i].value !== worstVal) {
    const secondVal = entries[i].value;
    while (i <= j && entries[i].value === secondVal) {
      out[entries[i].index] = "second";
      i++;
    }
  }

  return out;
}
