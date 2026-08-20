import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { getLatestCycleForGroup, loadReviewScreenData } from "@/lib/review-screen";

describe("getLatestCycleForGroup", () => {
  it("queries by groupId ordered by createdAt desc", async () => {
    const findFirst = vi.fn(async () => ({ id: "cycle-1" }));
    const db = { feedbackCycle: { findFirst } } as unknown as PrismaClient;

    const result = await getLatestCycleForGroup(db, "g1");

    expect(result).toEqual({ id: "cycle-1" });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { groupId: "g1" }, orderBy: { createdAt: "desc" } }),
    );
  });

  it("returns null when the group has no cycle", async () => {
    const db = {
      feedbackCycle: { findFirst: vi.fn(async () => null) },
    } as unknown as PrismaClient;
    await expect(getLatestCycleForGroup(db, "g1")).resolves.toBeNull();
  });
});

describe("loadReviewScreenData", () => {
  function fakeDb(cycle: any) {
    return {
      feedbackCycle: { findUnique: vi.fn(async () => cycle) },
    } as unknown as PrismaClient;
  }

  it("returns null when the cycle doesn't exist", async () => {
    const db = fakeDb(null);
    await expect(loadReviewScreenData(db, "missing")).resolves.toBeNull();
  });

  it("uses the submission's own fileUrl for a PDF submission", async () => {
    const db = fakeDb({
      id: "cycle-1",
      weekLabel: "W1",
      group: { id: "g1", name: "Group 1", members: [] },
      submission: { fileUrl: "submissions/cycle-1/submission.pdf", fileType: "PDF" },
      feedbacks: [],
    });

    const data = await loadReviewScreenData(db, "cycle-1");
    expect(data?.pdfObjectPath).toBe("submissions/cycle-1/submission.pdf");
  });

  it("uses the converted PDF path for a DOCX submission", async () => {
    const db = fakeDb({
      id: "cycle-1",
      weekLabel: "W1",
      group: { id: "g1", name: "Group 1", members: [] },
      submission: { fileUrl: "submissions/cycle-1/submission.docx", fileType: "DOCX" },
      feedbacks: [],
    });

    const data = await loadReviewScreenData(db, "cycle-1");
    expect(data?.pdfObjectPath).toBe("submissions/cycle-1/converted.pdf");
  });

  it("is null when there's no submission yet", async () => {
    const db = fakeDb({
      id: "cycle-1",
      weekLabel: "W1",
      group: { id: "g1", name: "Group 1", members: [] },
      submission: null,
      feedbacks: [],
    });

    const data = await loadReviewScreenData(db, "cycle-1");
    expect(data?.pdfObjectPath).toBeNull();
  });

  it("maps group feedback (targetUserId null) and per-member individual feedback status", async () => {
    const db = fakeDb({
      id: "cycle-1",
      weekLabel: "W1",
      group: {
        id: "g1",
        name: "Group 1",
        members: [
          { user: { id: "u1", name: "Alice", email: "alice@example.com" } },
          { user: { id: "u2", name: "Bob", email: "bob@example.com" } },
        ],
      },
      submission: null,
      feedbacks: [
        { targetUserId: null, score: 9, comment: "Great group work" },
        { targetUserId: "u1", score: 8, comment: "Good, Alice" },
      ],
    });

    const data = await loadReviewScreenData(db, "cycle-1");

    expect(data?.groupFeedback).toEqual({ score: 9, comment: "Great group work" });
    expect(data?.members).toEqual([
      {
        userId: "u1",
        name: "Alice",
        email: "alice@example.com",
        hasIndividualFeedback: true,
        individualFeedback: { score: 8, comment: "Good, Alice" },
      },
      {
        userId: "u2",
        name: "Bob",
        email: "bob@example.com",
        hasIndividualFeedback: false,
        individualFeedback: null,
      },
    ]);
  });
});
