import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  canAccessFeedback,
  getFeedbackAccessInfo,
  loadStudentFeedbackView,
} from "@/lib/student-feedback";

describe("canAccessFeedback", () => {
  it("lets a TEACHER access anything", () => {
    expect(canAccessFeedback({ role: "TEACHER", userId: "t1" }, { targetUserId: "someone-else" })).toBe(
      true,
    );
  });

  it("lets any student access group feedback (targetUserId null)", () => {
    expect(canAccessFeedback({ role: "STUDENT", userId: "u1" }, { targetUserId: null })).toBe(true);
  });

  it("lets a student access their own individual feedback", () => {
    expect(canAccessFeedback({ role: "STUDENT", userId: "u1" }, { targetUserId: "u1" })).toBe(true);
  });

  it("blocks a student from another member's individual feedback", () => {
    expect(canAccessFeedback({ role: "STUDENT", userId: "u1" }, { targetUserId: "u2" })).toBe(false);
  });
});

describe("getFeedbackAccessInfo", () => {
  it("returns groupId and targetUserId for an existing feedback", async () => {
    const db = {
      feedback: {
        findUnique: vi.fn(async () => ({ targetUserId: "u1", cycle: { groupId: "g1" } })),
      },
    } as unknown as PrismaClient;

    await expect(getFeedbackAccessInfo(db, "f1")).resolves.toEqual({
      groupId: "g1",
      targetUserId: "u1",
    });
  });

  it("returns null for a missing feedback", async () => {
    const db = {
      feedback: { findUnique: vi.fn(async () => null) },
    } as unknown as PrismaClient;
    await expect(getFeedbackAccessInfo(db, "missing")).resolves.toBeNull();
  });
});

describe("loadStudentFeedbackView", () => {
  function fakeDb(feedbacks: Array<{ id: string; targetUserId: string | null; score: number; comment: string }>) {
    return {
      feedback: {
        findFirst: vi.fn(async ({ where }: any) => {
          return feedbacks.find((f) => f.targetUserId === where.targetUserId) ?? null;
        }),
      },
    } as unknown as PrismaClient;
  }

  it("is 'waiting for review' (both null) when no feedback exists yet", async () => {
    const db = fakeDb([]);
    const view = await loadStudentFeedbackView(db, "cycle-1", "u1");
    expect(view).toEqual({ groupFeedback: null, individualFeedback: null });
  });

  it("returns group feedback and the student's own individual feedback only", async () => {
    const db = fakeDb([
      { id: "f-group", targetUserId: null, score: 8, comment: "Group comment" },
      { id: "f-mine", targetUserId: "u1", score: 7, comment: "My comment" },
      { id: "f-other", targetUserId: "u2", score: 9, comment: "Someone else's" },
    ]);

    const view = await loadStudentFeedbackView(db, "cycle-1", "u1");

    expect(view.groupFeedback).toEqual({ feedbackId: "f-group", score: 8, comment: "Group comment" });
    expect(view.individualFeedback).toEqual({ feedbackId: "f-mine", score: 7, comment: "My comment" });
  });
});
