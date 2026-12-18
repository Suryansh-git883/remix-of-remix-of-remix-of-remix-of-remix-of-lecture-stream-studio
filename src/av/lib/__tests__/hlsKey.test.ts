import { describe, it, expect } from "vitest";
import { rewriteKeyUrl } from "../hlsKey";

const video =
  "https://cdn.example.cc/abcd1234-1111-2222-3333-444455556666/hls/720/main.m3u8?Policy=P&Signature=S&Key-Pair-Id=K";

describe("rewriteKeyUrl", () => {
  it("sends PenPencil key requests to the video host's enc.key with the signature", () => {
    const key = "https://api.penpencil.co/v1/videos/get-hls-key?videoKey=abcd1234-1111-2222-3333-444455556666&key=enc.key";
    expect(rewriteKeyUrl(key, video)).toBe(
      "https://cdn.example.cc/abcd1234-1111-2222-3333-444455556666/hls/enc.key?Policy=P&Signature=S&Key-Pair-Id=K",
    );
  });

  it("uses URLPrefix when the playlist provides one", () => {
    const prefix = btoa("https://other.cdn/xyz");
    const key = `https://api.penpencil.xyz/v1/videos/get-hls-key?videoKey=v&URLPrefix=${prefix}&Signature=Z`;
    expect(rewriteKeyUrl(key, video)).toBe("https://other.cdn/xyz/hls/enc.key?Signature=Z");
  });

  it("leaves non-key URLs alone", () => {
    expect(rewriteKeyUrl("https://cdn.example.cc/seg1.ts", video)).toBe("https://cdn.example.cc/seg1.ts");
  });
});
