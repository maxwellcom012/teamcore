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
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return rows;
}
