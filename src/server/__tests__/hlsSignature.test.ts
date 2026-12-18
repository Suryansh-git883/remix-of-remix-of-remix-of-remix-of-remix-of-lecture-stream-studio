import { describe, expect, it } from "vitest";
import { resolveSignedChild } from "../hls-signature";

const master = new URL("https://d21q9jwutv8206.cloudfront.net/index.m3u8?Signature=abc&Key-Pair-Id=K1&Policy=p");

describe("resolveSignedChild", () => {
  it("carries the master playlist signature to quality playlists", () => {
    const u = new URL(resolveSignedChild("index_1.m3u8?start=1794022500", master));
    expect(u.pathname).toBe("/index_1.m3u8");
    expect(u.searchParams.get("start")).toBe("1794022500");
    expect(u.searchParams.get("Signature")).toBe("abc");
    expect(u.searchParams.get("Key-Pair-Id")).toBe("K1");
    expect(u.searchParams.get("Policy")).toBe("p");
  });

  it("does not copy the master's start offset onto chunks", () => {
    const variant = new URL("https://d21q9jwutv8206.cloudfront.net/index_1.m3u8?start=5&Signature=abc");
    const u = new URL(resolveSignedChild("index_1_2107718.ts?m=1727358511", variant));
    expect(u.searchParams.get("start")).toBeNull();
    expect(u.searchParams.get("m")).toBe("1727358511");
    expect(u.searchParams.get("Signature")).toBe("abc");
  });

  it("leaves links on other hosts untouched", () => {
    expect(resolveSignedChild("https://other.example/k.key", master)).toBe("https://other.example/k.key");
  });
});
