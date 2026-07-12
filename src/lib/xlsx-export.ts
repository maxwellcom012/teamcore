// Client-side Excel export helper. Uses SheetJS (xlsx) to build multi-sheet
// workbooks and trigger a browser download.
import * as XLSX from "xlsx";

export type ExcelSheet = {
  name: string;
  // Each row is a plain object; keys become headers.
  rows: Array<Record<string, unknown>>;
  // Optional column widths in characters.
  colWidths?: number[];
};

function sanitizeSheetName(name: string): string {
  // Excel: max 31 chars, no / \ ? * [ ]
  const cleaned = name.replace(/[/\\?*[\]]/g, "-").slice(0, 31);
  return cleaned || "Sheet";
}

export function downloadXlsx(filename: string, sheets: ExcelSheet[]): void {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  for (const sheet of sheets) {
    let name = sanitizeSheetName(sheet.name);
    let i = 1;
    while (usedNames.has(name)) {
      const suffix = ` (${++i})`;
      name = sanitizeSheetName(sheet.name.slice(0, 31 - suffix.length)) + suffix;
    }
    usedNames.add(name);

    const rows = sheet.rows.length > 0 ? sheet.rows : [{ "(empty)": "" }];
    const ws = XLSX.utils.json_to_sheet(rows);
    if (sheet.colWidths) {
      ws["!cols"] = sheet.colWidths.map((w) => ({ wch: w }));
    }
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const finalName = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, finalName);
}
