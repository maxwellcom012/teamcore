import { describe, expect, it } from "vitest";
import { extractJsonObject, repairTruncatedJson } from "@/lib/tactical-report/json-repair";

describe("tactical report AI response parsing", () => {
  it("parses clean JSON", () => {
    expect(extractJsonObject('{"title":"A","sections":[]}')).toEqual({
      title: "A",
      sections: [],
    });
  });

  it("parses JSON wrapped in a code fence and prose", () => {
    const content = 'Here you go:\n```json\n{"title":"A","sections":[{"id":"overview"}]}\n```\nDone.';
    expect(extractJsonObject(content)).toEqual({
      title: "A",
      sections: [{ id: "overview" }],
    });
  });

  it("repairs a response truncated in the middle of an array element", () => {
    const truncated =
      '{"title":"Match","sections":[{"id":"overview","paragraphs":["done"]},{"id":"attacking","paragraphs":["half senten';
    const parsed = extractJsonObject(truncated) as {
      title: string;
      sections: Array<{ id: string }>;
    };
    expect(parsed.title).toBe("Match");
    expect(parsed.sections[0]?.id).toBe("overview");
  });

  it("repairs a response truncated right after an object key", () => {
    const truncated = '{"title":"Match","sections":[{"id":"overview","paragraphs":';
    const parsed = extractJsonObject(truncated) as { title: string };
    expect(parsed.title).toBe("Match");
  });

  it("returns null when nothing is open to repair", () => {
    expect(repairTruncatedJson('{"a":1}')).toBe('{"a":1}');
  });

  it("throws a clear message when no JSON is present", () => {
    expect(() => extractJsonObject("sorry, no data")).toThrow(/no JSON object/);
  });
});
