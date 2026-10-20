// Stable palette for radar series.
//
// A single series keeps a deterministic colour derived from its id, so the same
// player/team looks the same across pages and refreshes. When several series
// share one chart, `seriesColors` guarantees every series gets a DIFFERENT and
// visually separated colour: the hash only sets the preferred slot, and any
// collision falls through to the next free slot in the palette. Comparing three
// players must never paint two of them the same shade.

const PALETTE = [
  "hsl(210, 90%, 55%)", // blue
  "hsl(0, 78%, 58%)",   // red
  "hsl(140, 60%, 42%)", // green
  "hsl(38, 92%, 52%)",  // amber
  "hsl(280, 60%, 60%)", // purple
  "hsl(190, 70%, 45%)", // teal
  "hsl(20, 85%, 55%)",  // orange
  "hsl(330, 70%, 55%)", // pink
];

/** Palette order used when more series share a chart than hashing can separate. */
const SPREAD = [0, 1, 2, 4, 5, 3, 7, 6];

function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seriesColor(id: string): string {
  return PALETTE[hash(id) % PALETTE.length] ?? PALETTE[0] ?? "";
}

/**
 * Distinct colour per id, stable for a given set of ids.
 * Beyond the palette length colours repeat — that is a hard limit of the ramp.
 */
export function seriesColors(ids: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const taken = new Set<number>();
  const pending: string[] = [];

  // Capture includes individual and combined series. Deduplicate BEFORE
  // resolving collisions: a pending id has not been written to out yet.
  for (const id of new Set(ids)) {
    const preferred = hash(id) % PALETTE.length;
    if (taken.has(preferred)) {
      pending.push(id);
      continue;
    }
    taken.add(preferred);
    out[id] = PALETTE[preferred] ?? seriesColor(id);
  }

  for (const id of pending) {
    const free = SPREAD.find((i) => !taken.has(i));
    if (free == null) {
      // More series than palette slots: fall back to the deterministic colour.
      out[id] = seriesColor(id);
      continue;
    }
    taken.add(free);
    out[id] = PALETTE[free] ?? seriesColor(id);
  }

  return out;
}
