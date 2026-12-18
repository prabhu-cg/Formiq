/** Remove control characters (keep tab/newline), normalise line endings, collapse excess blank lines. */
export function sanitizeInput(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

/** Lower-case, strip punctuation and collapse whitespace so near-duplicates compare equal. */
export function normalizeForCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
}

export function wordCount(s: string): number {
  const m = s.trim().match(/\S+/g);
  return m ? m.length : 0;
}

export function splitSentences(s: string): string[] {
  return s
    .split(/(?<=[.!?])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Split a free-text answer into list items on newlines, semicolons or bullet markers. */
export function splitListText(s: string): string[] {
  return s
    .split(/\n|;|•|(?:^|\s)[-*]\s/)
    .map((x) => x.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((x) => x.length > 0);
}

export function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Derive a short project name from the user's description without inventing content. */
export function deriveProjectName(description: string): string {
  const first = description.trim().split(/(?<=[.!?])\s|\n/)[0] ?? description;
  const cleaned = first
    .replace(/^(please\s+)?(can|could|would)\s+you\s+(please\s+)?(help\s+me\s+)?/i, "")
    .replace(/^(i\s+(want|need|would like|'d like|wish)\s+(you\s+)?to\s+|i\s+(want|need)\s+|help\s+me\s+(to\s+)?|let'?s\s+)/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  const base = cleaned || description.trim();
  return truncate(capitalize(base), 60) || "Untitled project";
}

/** Safe filename stem for downloads. */
export function safeFileName(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()
    .slice(0, 50);
  return s || "formiq";
}
