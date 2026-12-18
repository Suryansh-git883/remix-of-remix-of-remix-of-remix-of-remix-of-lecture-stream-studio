import { describe, it, expect } from "vitest";
import { e2eStatus } from "../aryavidya-player";

describe("e2eStatus (aryavidya video preparation)", () => {
  it("is ready only when c=1 carries a link", () => {
    expect(e2eStatus({ c: 1, s: "abc" })).toBe("ready");
    expect(e2eStatus({ c: 0, p: 40 })).toBe("pending");
  });
  it("fails on c=2 or e=1", () => {
    expect(e2eStatus({ c: 2 })).toBe("failed");
    expect(e2eStatus({ c: 0, e: 1 })).toBe("failed");
  });
});
