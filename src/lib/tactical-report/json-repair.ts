// Tolerant JSON extraction for AI responses.
//
// A model answer can be cut off mid-way (token limit) or wrapped in prose /
// code fences. A naive "first { to last }" slice then produces broken JSON
// (e.g. an unterminated array), so we repair the truncated tail by closing
// open strings, arrays and objects and dropping the incomplete trailing value.

function stripWrapper(content: string): string {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  const text = fenced?.[1] ?? content;
  const start = text.indexOf("{");
  if (start === -1) return "";
  return text.slice(start);
}

/**
 * Closes any structures that are still open at the end of `text`, discarding a
 * trailing partial value so the result parses. Returns null when unrepairable.
 */
export function repairTruncatedJson(text: string): string | null {
  const stack: Array<"{" | "["> = [];
  let inString = false;
  let escaped = false;
  // Index just after the last position where the document was syntactically
  // "at rest": a completed value or a structural comma/open bracket.
  let safeEnd = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;

    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') {
        inString = false;
        safeEnd = i + 1;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{" || ch === "[") {
      stack.push(ch);
      safeEnd = i + 1;
      continue;
    }
    if (ch === "}" || ch === "]") {
      const open = stack.pop();
      if (!open) return null;
      if ((ch === "}" && open !== "{") || (ch === "]" && open !== "[")) return null;
      safeEnd = i + 1;
      if (stack.length === 0) return text.slice(0, safeEnd);
      continue;
    }
    if (ch === "," || ch === ":") {
      safeEnd = i + 1;
      continue;
    }
    if (/[\d\w.+-]/.test(ch)) {
      // part of a literal number/true/false/null — safe once followed by
      // whitespace or a structural char, handled by those branches
      continue;
    }
  }

  if (stack.length === 0) return null;

  let body = text.slice(0, safeEnd).replace(/[,:]\s*$/, "");
  // A dangling object key ("title": with no value) must go too.
  body = body.replace(/,?\s*"(?:[^"\\]|\\.)*"\s*$/, (match, offset: number) => {
    // keep the string when it is a value inside an array or a completed pair
    const before = body.slice(0, offset).trimEnd();
    return before.endsWith(":") || before.endsWith(",") || /[[{]$/.test(before) ? match : match;
  });
  body = body.replace(/(:\s*)$/, "");
  if (/"\s*$/.test(body)) {
    const before = body.replace(/,?\s*"(?:[^"\\]|\\.)*"\s*$/, "").trimEnd();
    if (before.endsWith(":")) body = before.slice(0, -1).replace(/,?\s*"(?:[^"\\]|\\.)*"\s*$/, "");
  }
  body = body.replace(/[,]\s*$/, "");

  const closers = stack
    .reverse()
    .map((open) => (open === "{" ? "}" : "]"))
    .join("");
  return body + closers;
}

/** Parses the JSON object in an AI response, repairing a truncated tail. */
export function extractJsonObject(content: string): unknown {
  const text = stripWrapper(content);
  if (!text) throw new Error("AI returned no JSON object");

  const end = text.lastIndexOf("}");
  if (end > 0) {
    try {
      return JSON.parse(text.slice(0, end + 1));
    } catch {
      // fall through to repair
    }
  }

  const repaired = repairTruncatedJson(text);
  if (repaired) {
    try {
      return JSON.parse(repaired);
    } catch {
      // fall through
    }
  }
  throw new Error("AI returned an incomplete report — try generating it again");
}
