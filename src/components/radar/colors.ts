// Stable palette for radar series. Colours are derived deterministically
// from the entity id so the same player/team renders in the same colour
// across pages and refreshes.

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

function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seriesColor(id: string): string {
  return PALETTE[hash(id) % PALETTE.length];
}
