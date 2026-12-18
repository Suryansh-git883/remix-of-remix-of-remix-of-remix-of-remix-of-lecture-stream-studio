import { describe, expect, it } from "vitest";
import { canIssueKey, keyIsActive, studyName, summarizeKeys } from "./key-policy";

describe("delegated key rules", () => {
  it("allows only the main admin to issue admin keys", () => {
    expect(canIssueKey("admin", "admin", ["batch001"], [])).toBe(true);
    expect(canIssueKey("subadmin", "admin", ["batch001"], ["batch001"])).toBe(false);
  });
  it("restricts delegated basic keys to assigned batches", () => {
    expect(canIssueKey("subadmin", "basic", ["batch001"], ["batch001"])).toBe(true);
    expect(canIssueKey("subadmin", "basic", ["batch002"], ["batch001"])).toBe(false);
    expect(canIssueKey("admin", "basic", [], [])).toBe(false);
  });
  it("rejects revoked, expired and malformed-expiry keys", () => {
    const now = Date.parse("2026-12-12T00:00:00Z");
    expect(keyIsActive({ expiresAt: null }, now)).toBe(true);
    expect(keyIsActive({ revoked: true }, now)).toBe(false);
    expect(keyIsActive({ expiresAt: "2026-12-11T00:00:00Z" }, now)).toBe(false);
    expect(keyIsActive({ expiresAt: "invalid" }, now)).toBe(false);
  });
  it("uses the issuing admin name for child keys, My Studies for main keys", () => {
    expect(studyName("key-admin:123", "Arya Classes")).toBe("Arya Classes");
    expect(studyName("passcode-admin", "Arya Classes")).toBe("My Studies");
  });
  it("calculates recorded revenue, activation and active usage", () => {
    const now = Date.parse("2026-12-12T12:00:00Z");
    const common = { createdAt: "2026-12-10", revoked: false, expiresAt: null, createdBy: "Main admin" };
    expect(summarizeKeys([
      { ...common, kind: "basic", amount: 200, lastUsedAt: "2026-12-12T10:00:00Z" },
      { ...common, kind: "admin", amount: 0, lastUsedAt: null },
    ], now)).toMatchObject({ total: 2, revenue: 200, activationRate: 50, activeNow: 1, admins: 1, basic: 1 });
  });
});