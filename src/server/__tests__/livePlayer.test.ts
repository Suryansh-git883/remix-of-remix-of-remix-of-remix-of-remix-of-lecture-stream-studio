import { describe, it, expect } from "vitest";
import { buildPlayUrl } from "../aryavidya-player";

describe("live broadcast lookup", () => {
  it("uses the source's broadcast keys instead of recorded-lecture lookup", () => {
    const url = new URL(buildPlayUrl({
      video_id: "schedule1", batch_id: "batch1", subject_id_original: "batchsubject1",
      topic_id: "topic1", batchSubjectId: "batchsubject1", subject_id: "subject1",
      tags_id: "topic1", startTime: "1794630600", urlType: "awsVideo",
    }));
    expect(url.searchParams.get("batchSubjectId")).toBe("batchsubject1");
    expect(url.searchParams.get("subject_id")).toBe("subject1");
    expect(url.searchParams.get("startTime")).toBe("1794630600");
    expect(url.searchParams.has("subject_id_original")).toBe(false);
    expect(url.searchParams.has("topic_id")).toBe(false);
    expect(url.searchParams.has("video_type")).toBe(false);
  });
  it("retains recorded-lecture lookup for ordinary lectures", () => {
    const url = new URL(buildPlayUrl({ video_id: "schedule1", batch_id: "batch1", subject_id_original: "batchsubject1", topic_id: "topic1" }));
    expect(url.searchParams.get("subject_id_original")).toBe("batchsubject1");
    expect(url.searchParams.get("topic_id")).toBe("topic1");
    expect(url.searchParams.get("video_type")).toBe("pw");
  });
});