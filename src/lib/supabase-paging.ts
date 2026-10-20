// Data API row-cap safety.
//
// A single Supabase (PostgREST) response is capped at 1,000 rows. Any query
// that reads a whole match-event history therefore returns a silent partial
// page, and every metric computed on it looks arithmetically fine while being
// wrong. This helper pages through a query explicitly with a stable order, so
// a truncated read can never be presented as a complete history.
//
// Read-only: it changes no data and adds nothing to the database.

export const DATA_API_PAGE_SIZE = 1000;

export interface PagedResult<T> {
  rows: T[];
  /** false only if paging stopped early (never expected in practice). */
  complete: boolean;
}

/**
 * Runs `page(from, to)` repeatedly until a short page arrives.
 * The caller's query MUST apply a deterministic `.order(...)`.
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  pageSize: number = DATA_API_PAGE_SIZE,
  concurrency: number = 6,
): Promise<T[]> {
  // Pages are requested in parallel batches (stable order keeps them
  // disjoint) and reassembled in order; stops at the first short page.
  const chunks: T[][] = [];
  for (let base = 0; ; base += concurrency) {
    const batch = await Promise.all(
      Array.from({ length: concurrency }, async (_, i) => {
        const from = (base + i) * pageSize;
        const { data, error } = await page(from, from + pageSize - 1);
        if (error) throw new Error(error.message);
        return (data ?? []) as T[];
      }),
    );
    for (const chunk of batch) {
      chunks.push(chunk);
      if (chunk.length < pageSize) return chunks.flat();
    }
  }
}

/**
 * Scale-safe read of rows for many matches: one keyset-paged stream per match
 * (`id > lastId`, never OFFSET), a bounded number of matches in parallel.
 * Each request costs the same no matter how many million rows the table
 * holds, because it walks the (match_id, id) index directly.
 *
 * `page(matchId, afterId, limit)` MUST filter `.eq("match_id", matchId)`,
 * apply `.gt("id", afterId)` when afterId is set, `.order("id")` and `.limit(limit)`.
 * Rows must expose `id`. Results keep match order, then id order.
 */
export async function fetchRowsByMatch<T extends { id: string }>(
  matchIds: string[],
  page: (
    matchId: string,
    afterId: string | null,
    limit: number,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  pageSize: number = DATA_API_PAGE_SIZE,
  concurrency: number = 8,
): Promise<T[]> {
  const results: T[][] = new Array(matchIds.length);
  let next = 0;
  async function worker() {
    while (next < matchIds.length) {
      const i = next++;
      const rows: T[] = [];
      let after: string | null = null;
      for (;;) {
        const { data, error } = await page(matchIds[i], after, pageSize);
        if (error) throw new Error(error.message);
        const chunk = (data ?? []) as T[];
        rows.push(...chunk);
        if (chunk.length < pageSize) break;
        after = chunk[chunk.length - 1].id;
      }
      results[i] = rows;
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, matchIds.length) }, worker),
  );
  return results.flat();
}
