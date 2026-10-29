// Stage C — opaque tie-group interface (EXPERIMENTAL, NOT AUTHORITATIVE).
//
// Analytical code never receives a multi-member group as an indexable array.
// The only way to observe an internal order is `admissibleOrders()`, which
// yields EVERY permutation; callers must keep only conclusions that hold for
// all of them. This module must not sort or compare identifiers (enforced by
// a static check in the Stage C tests). Serialization-only sorting lives in
// candidate-chronology.ts / serialize.ts.

import type { CandidateChronologyArtifact } from "./candidate-chronology";

export function factorial(n: number): number {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

export class TieGroup {
  readonly #ids: readonly string[];
  readonly index: number;
  readonly size: number;
  readonly material: boolean;
  /** Test probe: number of permutations handed out (enumeration call count). */
  static enumeratedOrders = 0;

  constructor(index: number, ids: readonly string[], material: boolean) {
    this.#ids = [...ids];
    this.index = index;
    this.size = ids.length;
    this.material = material;
  }

  /** Unordered membership. A Set carries no chronology claim. */
  members(): ReadonlySet<string> {
    return new Set(this.#ids);
  }

  has(id: string): boolean {
    return this.#ids.includes(id);
  }

  admissibleOrderCount(): number {
    return factorial(this.size);
  }

  /** Every admissible internal order (Heap's algorithm). No order is preferred. */
  *admissibleOrders(): Generator<readonly string[]> {
    const a = [...this.#ids];
    const n = a.length;
    const c = new Array<number>(n).fill(0);
    TieGroup.enumeratedOrders++;
    yield [...a];
    let i = 0;
    while (i < n) {
      if (c[i]! < i) {
        const j = i % 2 === 0 ? 0 : c[i]!;
        const t = a[j]!;
        a[j] = a[i]!;
        a[i] = t;
        TieGroup.enumeratedOrders++;
        yield [...a];
        c[i]!++;
        i = 0;
      } else {
        c[i] = 0;
        i++;
      }
    }
  }
}

/** Opaque handles for an artifact's proven partial order, in group-index order. */
export function openGroups(artifact: CandidateChronologyArtifact): TieGroup[] {
  const out: TieGroup[] = [];
  artifact.orderGroups.forEach((g, i) => {
    if (g.index !== i) throw new Error(`orderGroups index mismatch at ${i}`);
    out.push(new TieGroup(g.index, g.eventIds, g.material));
  });
  return out;
}

/**
 * Total-order access is refused whenever any material tie exists, so no
 * consumer can silently treat serialization order as chronology.
 */
export function iterateTotalOrder(artifact: CandidateChronologyArtifact): string[] {
  if (artifact.basis === "unresolved") {
    throw new Error("iterateTotalOrder: period chronology is unresolved");
  }
  if (artifact.orderGroups.some((g) => g.material || g.eventIds.length > 1)) {
    throw new Error("iterateTotalOrder: material tie groups present; no total order exists");
  }
  return artifact.orderGroups.map((g) => g.eventIds[0]!);
}
