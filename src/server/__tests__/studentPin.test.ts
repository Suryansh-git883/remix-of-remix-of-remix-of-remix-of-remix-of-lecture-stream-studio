import { describe, expect, it } from "vitest";
import { evaluatePin, hashPin, PIN_MAX_FAILS } from "../student-pin";

describe("student PIN", () => {
  it("asks a new basic key to choose a PIN, then saves it", async () => {
    expect((await evaluatePin({ kind: "basic" }, undefined)).outcome).toBe("setup");
    const r = await evaluatePin({ kind: "basic" }, "4821");
    expect(r.outcome).toBe("ok");
    expect(String(r.update?.["pinHash"])).not.toContain("4821");
  });
  it("rejects a PIN that is not 4 to 6 digits", async () => {
    expect((await evaluatePin({ kind: "basic" }, "12a4")).outcome).toBe("format");
    expect((await evaluatePin({ kind: "basic" }, "123")).outcome).toBe("format");
  });
  it("requires the saved PIN and rejects a wrong one", async () => {
    const doc = { kind: "basic", pinHash: await hashPin("4821") };
    expect((await evaluatePin(doc, undefined)).outcome).toBe("enter");
    expect((await evaluatePin(doc, "4821")).outcome).toBe("ok");
    expect((await evaluatePin(doc, "1111")).outcome).toBe("wrong");
  });
  it("locks after too many wrong PINs, even for the right PIN", async () => {
    const doc = { kind: "basic", pinHash: await hashPin("4821"), pinFails: PIN_MAX_FAILS - 1 };
    const r = await evaluatePin(doc, "0000");
    expect(r.outcome).toBe("locked");
    expect((await evaluatePin({ ...doc, ...r.update }, "4821")).outcome).toBe("locked");
  });
  it("lets a reset key choose a new PIN", async () => {
    expect((await evaluatePin({ kind: "basic", pinHash: null }, undefined)).outcome).toBe("setup");
  });
  it("does not ask admin keys for a PIN", async () => {
    expect((await evaluatePin({ kind: "admin" }, undefined)).outcome).toBe("ok");
  });
});
