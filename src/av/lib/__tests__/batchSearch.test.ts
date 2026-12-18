import { describe, expect, it } from "vitest";
import { searchBatches } from "../batchSearch";

const list = [
  { name: "Lakshya JEE 2025", byName: "Physics Wallah", exam: "IIT_JEE", language: "Hinglish" },
  { name: "Yakeen NEET 2.0 2025", byName: "PW", exam: "NEET", language: "Hindi" },
  { name: "Arjuna JEE 2026", byName: "PW", exam: "IIT_JEE", language: "Hindi" },
];

describe("batch search", () => {
  it("finds batches when words are in any order", () => {
    expect(searchBatches(list, "2025 lakshya").results.map((b) => b.name)).toEqual(["Lakshya JEE 2025"]);
  });
  it("matches words across name, exam and language", () => {
    expect(searchBatches(list, "hindi jee").results.map((b) => b.name)).toEqual(["Arjuna JEE 2026"]);
  });
  it("ignores punctuation and case", () => {
    expect(searchBatches(list, "YAKEEN-neet").results).toHaveLength(1);
  });
  it("falls back to closest matches when no batch has every word", () => {
    const r = searchBatches(list, "lakshya biology");
    expect(r.partial).toBe(true);
    expect(r.results[0]?.name).toBe("Lakshya JEE 2025");
  });
});
