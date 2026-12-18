import { describe, it, expect } from "vitest";
import { batchIdsInRequest, batchesAllowed, filterBatchIndex, generateKey, normalizeKey } from "../access-rules";

const A = "6a0ec037c86c1f2f92b3c0d5";
const B = "65d862392b1da90018ad8f3b";

describe("access rules", () => {
  it("finds batch ids in upstream paths and query params", () => {
    expect(batchIdsInRequest(`v2/batches/${A}/subject/x/contents`, new URLSearchParams())).toEqual([A]);
    expect(batchIdsInRequest("v3/test-service/tests", new URLSearchParams(`batchId=${B}`))).toEqual([B]);
  });
  it("blocks a request for a batch the key doesn't unlock", () => {
    expect(batchesAllowed([A], [A])).toBe(true);
    expect(batchesAllowed([A], [A, B])).toBe(false);
  });
  it("shows only unlocked batches in the batch list", () => {
    const text = JSON.stringify({ batches: [{ batch_id: A, name: "a" }, { batch_id: B, name: "b" }] });
    expect(JSON.parse(filterBatchIndex(text, [B])).batches.map((b: { batch_id: string }) => b.batch_id)).toEqual([B]);
  });
  it("makes 16-character keys that match however they are typed", () => {
    const key = generateKey();
    expect(key).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(normalizeKey(` ${key.toLowerCase().replace(/-/g, " ")} `)).toBe(key.replace(/-/g, ""));
  });
});
