// Shared numeric aggregation helpers. Kept generic on purpose so any metric
// group can consume them without pulling domain-specific predicates.

export function meanBy<T>(xs: T[], f: (x: T) => number | null | undefined): number | undefined {
  let sum = 0,
    n = 0;
  for (const x of xs) {
    const v = f(x);
    if (v != null && !Number.isNaN(v)) {
      sum += v;
      n++;
    }
  }
  return n > 0 ? sum / n : undefined;
}

export function sumBy<T>(xs: T[], f: (x: T) => number | null | undefined): number {
  let sum = 0;
  for (const x of xs) {
    const v = f(x);
    if (v != null && !Number.isNaN(v)) sum += v;
  }
  return sum;
}

export function ratio(num: number, den: number): number | undefined {
  return den > 0 ? num / den : undefined;
}

export function stddev(xs: number[]): number | undefined {
  if (xs.length === 0) return undefined;
  let m = 0;
  for (const x of xs) m += x;
  m /= xs.length;
  let v = 0;
  for (const x of xs) v += (x - m) * (x - m);
  return Math.sqrt(v / xs.length);
}
