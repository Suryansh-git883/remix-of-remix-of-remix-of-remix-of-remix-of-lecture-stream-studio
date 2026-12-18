// Word-based batch search: every word may appear anywhere, in any order, in any field.
export interface SearchableBatch {
  name?: string;
  byName?: string;
  exam?: string;
  language?: string;
  class?: string;
  start_date?: string;
}

export const normalize = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const tokensOf = (q: string) => [...new Set(normalize(q).split(" ").filter(Boolean))];

function haystack(b: SearchableBatch) {
  const year = (b.start_date || "").slice(0, 4);
  const text = normalize([b.name, b.byName, b.exam, b.language, b.class ? `class ${b.class}` : "", year].filter(Boolean).join(" "));
  return { text, compact: text.replace(/ /g, "") };
}

/** Number of query words found in the batch (0 = no match). */
export function matchScore(b: SearchableBatch, tokens: string[]) {
  const h = haystack(b);
  let n = 0;
  for (const t of tokens) if (h.text.includes(t) || h.compact.includes(t)) n++;
  return n;
}

/**
 * Batches containing every word come first. When nothing contains all words,
 * fall back to batches containing the most words so the list is never empty.
 */
export function searchBatches<T extends SearchableBatch>(batches: T[], query: string): { results: T[]; partial: boolean } {
  const tokens = tokensOf(query);
  if (!tokens.length) return { results: batches, partial: false };
  const scored: { b: T; s: number; inName: boolean }[] = [];
  for (const b of batches) {
    const s = matchScore(b, tokens);
    if (s) scored.push({ b, s, inName: tokens.every((t) => normalize(b.name || "").includes(t)) });
  }
  const full = scored.filter((x) => x.s === tokens.length);
  if (full.length) {
    full.sort((a, b) => Number(b.inName) - Number(a.inName));
    return { results: full.map((x) => x.b), partial: false };
  }
  scored.sort((a, b) => b.s - a.s);
  return { results: scored.map((x) => x.b), partial: scored.length > 0 };
}
