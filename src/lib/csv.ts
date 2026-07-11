// Simple CSV export helper. Values are quoted; commas/quotes/newlines are escaped.
function escapeCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv<T extends Record<string, unknown>>(rows: T[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const head = headers.map(escapeCell).join(",");
  const body = rows.map((r) => headers.map((h) => escapeCell(r[h])).join(",")).join("\n");
  return head + "\n" + body;
}

export function downloadCsv<T extends Record<string, unknown>>(filename: string, rows: T[]): void {
  const csv = toCsv(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
