import { beforeEach, expect, test } from "vitest";
import { getEnrolled, isEnrolled, toggleEnrolled } from "../enrolled";

const mem: Record<string, string> = {};
beforeEach(() => {
  (globalThis as any).window = globalThis;
  (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
});

test("one click enrolls, a second click removes", () => {
  toggleEnrolled({ batch_id: "b1", name: "Lakshya" });
  expect(isEnrolled("b1")).toBe(true);
  expect(getEnrolled().length).toBe(1);
  toggleEnrolled({ batch_id: "b1", name: "Lakshya" });
  expect(isEnrolled("b1")).toBe(false);
});
