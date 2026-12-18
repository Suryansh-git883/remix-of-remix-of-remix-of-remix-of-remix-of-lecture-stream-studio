import { describe, expect, it, vi, beforeEach } from "vitest";

const store: Record<string, Record<string, unknown>> = {};
vi.mock("../firebase", () => ({
  queryDocs: async () => (store["k1"] ? [{ id: "k1", ...store["k1"] }] : []),
  getDoc: async (path: string) => (path === "accessKeys/k1" ? { id: "k1", ...store["k1"] } : null),
  mergeDoc: async (path: string, data: Record<string, unknown>) => { if (path === "accessKeys/k1") Object.assign(store["k1"]!, data); },
}));

const KEY = "ABCD-EFGH-IJKL-MNOP";
const dev = (n: number) => String(n).repeat(32).slice(0, 32).replace(/\d/g, (d) => "abcdef0123"[Number(d)]!);

describe("one key on at most 2 devices", () => {
  beforeEach(() => { vi.resetModules(); store["k1"] = { batchIds: ["batch001"], createdBy: "passcode-admin", revoked: false, devices: [] }; });

  it("allows the first two devices and refuses a third", async () => {
    const { claimDevice } = await import("../access");
    expect((await claimDevice(KEY, dev(1))).ok).toBe(true);
    expect((await claimDevice(KEY, dev(2))).ok).toBe(true);
    expect(await claimDevice(KEY, dev(3))).toEqual({ ok: false, reason: "full" });
  });

  it("lets an already registered device sign in again", async () => {
    const { claimDevice } = await import("../access");
    await claimDevice(KEY, dev(1));
    await claimDevice(KEY, dev(2));
    expect((await claimDevice(KEY, dev(1))).ok).toBe(true);
  });

  it("accepts a new device again after the devices are reset", async () => {
    const { claimDevice } = await import("../access");
    await claimDevice(KEY, dev(1));
    await claimDevice(KEY, dev(2));
    store["k1"]!["devices"] = [];
    vi.resetModules();
    const fresh = await import("../access");
    expect((await fresh.claimDevice(KEY, dev(3))).ok).toBe(true);
  });
});
