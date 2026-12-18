import { describe, it, expect } from "vitest";
import { classState, playerParamsFor } from "../liveClass";

const item = (over: Record<string, unknown> = {}) => ({
  _id: "s1",
  data: {
    _id: "s1",
    batchId: "b1",
    batchSubjectId: "bs1",
    startTime: "2026-11-11T15:30:00.000Z",
    endTime: "2026-11-11T16:30:00.000Z",
    topic: "Class",
    urlType: "penpencilvdo",
    videoDetails: { id: "v1", name: "Class" },
    ...over,
  },
});

describe("today's classes", () => {
  it("is upcoming before start, live during, ended after", () => {
    expect(classState(item(), Date.parse("2026-11-11T15:00:00Z"))).toBe("upcoming");
    expect(classState(item(), Date.parse("2026-11-11T16:00:00Z"))).toBe("live");
    expect(classState(item(), Date.parse("2026-11-11T17:00:00Z"))).toBe("ended");
  });
  it("trusts the site's own tag", () => {
    expect(classState({ ...item(), tag: "Ended" }, Date.parse("2026-11-11T16:00:00Z"))).toBe("ended");
  });
  it("does not treat a completed live lecture as currently live", () => {
    expect(classState({ ...item(), tag: "Live Ended" }, Date.parse("2026-11-11T16:00:00Z"))).toBe("ended");
  });
  it("does not enable an upcoming live class before the source starts it", () => {
    expect(classState({ ...item(), tag: "Upcoming Live" }, Date.parse("2026-11-11T16:00:00Z"))).toBe("upcoming");
  });
  it("opens the player with schedule id as video_id and video id as video_key", () => {
    const p = playerParamsFor(item(), "b1");
    expect(p.get("video_id")).toBe("s1");
    expect(p.get("video_key")).toBe("v1");
    expect(p.get("subject_id_original")).toBe("bs1");
  });
});

describe("live class player details", () => {
  it("passes the details aryavidya's player needs to find a live stream", () => {
    const p = playerParamsFor(
      item({
        _id: "6af4af67c25b276e1e4e5b82",
        startTime: "2026-11-12T10:15:00.000Z",
        slug: "wave-optics-3",
        dRoomId: "room1",
        conversationId: "conv1",
        bookingId: "booking1",
        subjectId: { _id: "subj1" },
        tags: [{ _id: "tag1" }],
        urlType: "awsVideo",
        videoDetails: null,
      }),
      "b1",
    );
    expect(p.get("batchSubjectId")).toBe("bs1");
    expect(p.get("subject_id")).toBe("subj1");
    expect(p.get("tags_id")).toBe("tag1");
    expect(p.get("dRoomId")).toBe("room1");
    expect(p.get("conversationId")).toBe("conv1");
    expect(p.get("bookingId")).toBe("booking1");
    expect(p.get("slug")).toBe("wave-optics-3");
    expect(p.get("startTime")).toBe("1794478500");
    expect(p.get("urlType")).toBe("awsVideo");
  });
});
