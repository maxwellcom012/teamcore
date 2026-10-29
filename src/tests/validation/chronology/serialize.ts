// Stage C — serialization (the ONLY candidate module allowed to sort).
// Sorting here exists purely for deterministic, byte-reproducible output. It
// never feeds back into analysis and is not a chronology claim.

import type { PeriodAnalysis } from "./partial-order-analysis";

const SET_LIKE = new Set(["unresolved", "excluded", "inputFingerprints"]);

function canon(v: unknown, key = ""): unknown {
  if (Array.isArray(v)) {
    const items = v.map((x) => canon(x));
    if (SET_LIKE.has(key)) {
      return items
        .map((x) => JSON.stringify(x))
        .sort()
        .map((s) => JSON.parse(s) as unknown);
    }
    return items;
  }
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      out[k] = canon((v as Record<string, unknown>)[k], k);
    }
    return out;
  }
  return v;
}

export function serializeCanonical(v: unknown): string {
  return JSON.stringify(canon(v));
}

/** Rename every event id in an analysis through `map` (used for relabeling checks). */
export function mapAnalysisIds(a: PeriodAnalysis, map: (id: string) => string): PeriodAnalysis {
  const remapKeys = <T>(r: Record<string, T>, f: (x: T) => T = (x) => x) =>
    Object.fromEntries(Object.entries(r).map(([k, x]) => [map(k), f(x)]));
  const metric = <M extends { unresolved: { ref: string; reason: string }[]; excluded?: { ref: string; reason: string }[] }>(m: M): M => ({
    ...m,
    unresolved: m.unresolved.map((u) => ({ ...u, ref: u.ref.includes(":") ? u.ref : map(u.ref) })),
    ...(m.excluded ? { excluded: m.excluded.map((u) => ({ ...u, ref: map(u.ref) })) } : {}),
  });
  return {
    ...a,
    boundaries: remapKeys(a.boundaries),
    membership: remapKeys(a.membership, (m) => (m.status === "established" ? { ...m, start: map(m.start) } : m)),
    eventStatus: remapKeys(a.eventStatus),
    losses: metric(a.losses),
    recoveries: metric(a.recoveries),
    quickRecoveries: metric(a.quickRecoveries),
  };
}

/** Analytical conclusions only: input fingerprints legitimately change when ids are relabeled. */
export function conclusions(a: PeriodAnalysis): string {
  const strip = <T extends { inputFingerprints: string[] }>(m: T) => ({ ...m, inputFingerprints: [] });
  return serializeCanonical({
    ...a,
    inputFingerprints: [],
    losses: strip(a.losses),
    recoveries: strip(a.recoveries),
    quickRecoveries: strip(a.quickRecoveries),
    quickRecoveryRate: strip(a.quickRecoveryRate),
  });
}
