import { describe, it, expect } from "vitest";
import { playsDirectly } from "../lectureSource";

describe("playsDirectly", () => {
  it("sends protected lecture links through aryavidya first", () => {
    expect(playsDirectly("https://d1d34p8vz63oiq.cloudfront.net/abc/master.mpd", "penpencilvdo")).toBe(false);
    expect(playsDirectly("https://d1d34p8vz63oiq.cloudfront.net/abc/master.mpd", undefined)).toBe(false);
  });
  it("plays YouTube links straight away", () => {
    expect(playsDirectly("https://www.youtube.com/watch?v=abcdefgh", "youtube")).toBe(true);
  });
});
