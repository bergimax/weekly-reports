import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  isCycleFullyReviewed,
  refreshCycleStatus,
  upsertGroupFeedback,
  upsertIndividualFeedback,
} from "@/lib/feedback";

function fakeDb(opts: {
  cycleGroupId?: string;
  members?: string[];
  feedbacks?: Array<{ targetUserId: string | null; score: number; comment: string }>;
}) {
  const feedbacks = opts.feedbacks ?? [];
  const members = (opts.members ?? []).map((userId) => ({ userId }));
  const upsertCalls: any[] = [];
  const updateStatusCalls: any[] = [];

  return {
    upsertCalls,
    updateStatusCalls,
    feedbacks,
    db: {
      feedbackCycle: {
        findUnique: vi.fn(async () =>
          opts.cycleGroupId ? { groupId: opts.cycleGroupId } : null,
        ),
        update: vi.fn(async ({ data }: any) => {
          updateStatusCalls.push(data);
          return { status: data.status };
        }),
      },
      groupMember: {
        findMany: vi.fn(async () => members),
      },
      feedback: {
        findFirst: vi.fn(async ({ where }: any) => {
          return feedbacks.find((f) => f.targetUserId === where.targetUserId) ?? null;
        }),
        findMany: vi.fn(async ({ where }: any) => {
          const ids: string[] = where.targetUserId.in;
          return feedbacks
            .filter((f) => f.targetUserId !== null && ids.includes(f.targetUserId))
            .map((f) => ({ targetUserId: f.targetUserId }));
        }),
        create: vi.fn(async ({ data }: any) => {
          feedbacks.push(data);
          return data;
        }),
        update: vi.fn(async ({ data }: any) => {
          Object.assign(feedbacks[0], data);
          return feedbacks[0];
        }),
        upsert: vi.fn(async ({ where, create, update }: any) => {
          upsertCalls.push({ where, create, update });
          const row = { ...create, ...update };
          feedbacks.push(row);
          return row;
        }),
      },
    } as unknown as PrismaClient,
  };
}

describe("upsertGroupFeedback", () => {
  it("creates a Feedback with targetUserId null and refreshes the cycle status", async () => {
    const { db, feedbacks, updateStatusCalls } = fakeDb({ cycleGroupId: "g1", members: [] });

    await upsertGroupFeedback(db, { cycleId: "cycle-1", teacherId: "t1", score: 8, comment: "Good" });

    expect(feedbacks).toEqual([
      { cycleId: "cycle-1", teacherId: "t1", targetUserId: null, score: 8, comment: "Good" },
    ]);
    // No members -> group feedback alone is enough for REVIEWED.
    expect(updateStatusCalls[0]).toMatchObject({ status: "REVIEWED" });
  });

  it("updates the existing row instead of creating a second one on a repeat save", async () => {
    const { db, feedbacks } = fakeDb({
      cycleGroupId: "g1",
      members: [],
      feedbacks: [{ targetUserId: null, score: 5, comment: "First pass" }],
    });

    await upsertGroupFeedback(db, { cycleId: "cycle-1", teacherId: "t1", score: 8, comment: "Revised" });

    expect(feedbacks).toHaveLength(1);
    expect(feedbacks[0]).toMatchObject({ score: 8, comment: "Revised" });
  });
});

describe("upsertIndividualFeedback", () => {
  it("upserts with the given targetUserId", async () => {
    const { db, upsertCalls } = fakeDb({ cycleGroupId: "g1", members: ["u1"] });

    await upsertIndividualFeedback(db, {
      cycleId: "cycle-1",
      teacherId: "t1",
      targetUserId: "u1",
      score: 7,
      comment: "Fine",
    });

    expect(upsertCalls[0].where).toEqual({
      cycleId_targetUserId: { cycleId: "cycle-1", targetUserId: "u1" },
    });
  });
});

describe("isCycleFullyReviewed", () => {
  it("is false with no group feedback at all", async () => {
    const { db } = fakeDb({ cycleGroupId: "g1", members: ["u1"] });
    await expect(isCycleFullyReviewed(db, "cycle-1")).resolves.toBe(false);
  });

  it("is true when there's a group feedback and no members to review individually", async () => {
    const { db } = fakeDb({
      cycleGroupId: "g1",
      members: [],
      feedbacks: [{ targetUserId: null, score: 8, comment: "x" }],
    });
    await expect(isCycleFullyReviewed(db, "cycle-1")).resolves.toBe(true);
  });

  it("is false when the group feedback exists but not every member has individual feedback", async () => {
    const { db } = fakeDb({
      cycleGroupId: "g1",
      members: ["u1", "u2"],
      feedbacks: [
        { targetUserId: null, score: 8, comment: "x" },
        { targetUserId: "u1", score: 7, comment: "y" },
      ],
    });
    await expect(isCycleFullyReviewed(db, "cycle-1")).resolves.toBe(false);
  });

  it("is true once the group feedback and every member's individual feedback exist", async () => {
    const { db } = fakeDb({
      cycleGroupId: "g1",
      members: ["u1", "u2"],
      feedbacks: [
        { targetUserId: null, score: 8, comment: "x" },
        { targetUserId: "u1", score: 7, comment: "y" },
        { targetUserId: "u2", score: 9, comment: "z" },
      ],
    });
    await expect(isCycleFullyReviewed(db, "cycle-1")).resolves.toBe(true);
  });
});

describe("refreshCycleStatus", () => {
  it("sets SUBMITTED when not fully reviewed", async () => {
    const { db, updateStatusCalls } = fakeDb({ cycleGroupId: "g1", members: ["u1"] });
    await refreshCycleStatus(db, "cycle-1");
    expect(updateStatusCalls[0]).toEqual({ status: "SUBMITTED" });
  });

  it("sets REVIEWED when fully reviewed", async () => {
    const { db, updateStatusCalls } = fakeDb({
      cycleGroupId: "g1",
      members: ["u1"],
      feedbacks: [
        { targetUserId: null, score: 8, comment: "x" },
        { targetUserId: "u1", score: 7, comment: "y" },
      ],
    });
    await refreshCycleStatus(db, "cycle-1");
    expect(updateStatusCalls[0]).toEqual({ status: "REVIEWED" });
  });
});
