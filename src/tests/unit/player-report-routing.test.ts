// The Player Analysis export must be routed by SELECTION, never by the
// on-screen view mode. Selecting three players and asking for a PDF has to
// produce a comparison report, not the "exactly one player" refusal.

import { describe, expect, it } from "vitest";
import { resolveReportKind } from "@/components/player-analysis/use-analysis-export";
import { PDF, A4, contentWidth, dataTable, notAvailable, section } from "@/lib/pdf-design";

describe("player report routing", () => {
  it("routes a single selected player to the individual report", () => {
    expect(resolveReportKind("auto", 1)).toBe("individual");
  });

  it("routes two or more selected players to the comparison report", () => {
    for (const n of [2, 3, 4, 6, 11]) {
      expect(resolveReportKind("auto", n)).toBe("comparison");
    }
  });

  it("refuses only an empty selection", () => {
    expect(resolveReportKind("auto", 0)).toBeNull();
    expect(resolveReportKind("cards", 0)).toBeNull();
  });

  it("keeps the squad cards request explicit for any non-empty selection", () => {
    expect(resolveReportKind("cards", 1)).toBe("cards");
    expect(resolveReportKind("cards", 5)).toBe("cards");
  });
});

describe("pdf design system", () => {
  it("keeps A4 content width inside the printable area", () => {
    expect(contentWidth("portrait")).toBeLessThan(A4.portraitWidth);
    expect(contentWidth("landscape")).toBeLessThan(A4.landscapeWidth);
    expect(contentWidth("portrait")).toBe(A4.portraitWidth - A4.margin * 2);
  });

  it("keeps a section heading with its first body block (no orphan headings)", () => {
    const s = section({
      title: "Passing",
      body: [{ text: "first" }, { text: "second" }],
      width: contentWidth("portrait"),
    }) as { stack: { unbreakable?: boolean }[] };
    expect(s.stack[0]?.unbreakable).toBe(true);
  });

  it("repeats table headers and never breaks rows across pages", () => {
    const t = dataTable({
      columns: [{ header: "Metric" }, { header: "Value" }],
      rows: [[{ text: "Passes" }, { text: "12" }]],
    }) as { table: { headerRows: number; dontBreakRows: boolean; keepWithHeaderRows: number } };
    expect(t.table.headerRows).toBe(1);
    expect(t.table.dontBreakRows).toBe(true);
    expect(t.table.keepWithHeaderRows).toBe(1);
  });

  it("renders an explicit unavailable state instead of a zero", () => {
    const n = notAvailable("No attempts in this scope.") as { stack: { text: string }[] };
    const text = JSON.stringify(n);
    expect(text).toContain("Not available");
    expect(text).toContain("No attempts in this scope.");
    expect(text).not.toContain(">0<");
  });

  it("uses one print accent, not the app theme colours", () => {
    expect(PDF.accent).toMatch(/^#[0-9a-f]{6}$/i);
    expect(PDF.paper).toBe("#ffffff");
  });
});
