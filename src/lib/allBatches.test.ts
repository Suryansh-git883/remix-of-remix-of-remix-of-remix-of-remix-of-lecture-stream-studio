import { describe, expect, it } from "vitest";
import { ALL_BATCHES, batchCountLabel, canIssueKey, holdsBatch } from "./key-policy";
import { batchesAllowed, filterBatchIndex } from "@/server/access-rules";

const A = "6a0ec037c86c1f2f92b3c0d5";
const B = "65d862392b1da90018ad8f3b";

describe("all-batches keys", () => {
  it("only the main admin can grant every batch", () => {
    expect(canIssueKey("admin", "basic", [ALL_BATCHES], [])).toBe(true);
    expect(canIssueKey("admin", "admin", [ALL_BATCHES], [])).toBe(true);
    expect(canIssueKey("subadmin", "basic", [ALL_BATCHES], [A])).toBe(false);
    expect(canIssueKey("subadmin", "basic", [ALL_BATCHES], [ALL_BATCHES])).toBe(false);
  });
  it("an admin holding every batch may issue keys for any single batch", () => {
    expect(canIssueKey("subadmin", "basic", [A, B], [ALL_BATCHES])).toBe(true);
  });
  it("an all-batches key opens any batch but still rejects malformed ids", () => {
    expect(holdsBatch([ALL_BATCHES], A)).toBe(true);
    expect(batchesAllowed([ALL_BATCHES], [A, B])).toBe(true);
    expect(batchesAllowed([ALL_BATCHES], ["../x"])).toBe(false);
    expect(batchesAllowed([A], [B])).toBe(false);
  });
  it("an all-batches key sees the whole batch list", () => {
    const text = JSON.stringify({ batches: [{ batch_id: A }, { batch_id: B }] });
    expect(JSON.parse(filterBatchIndex(text, [ALL_BATCHES])).batches).toHaveLength(2);
  });
  it("labels stored batch lists", () => {
    expect(batchCountLabel([ALL_BATCHES])).toBe("All batches");
    expect(batchCountLabel([A])).toBe("1 batch");
    expect(batchCountLabel([A, B])).toBe("2 batches");
  });
});
