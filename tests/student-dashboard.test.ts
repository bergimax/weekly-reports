import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { getStudentDashboardData } from "@/lib/student-dashboard";

function fakeDb(feedbacks: Array<{ score: number; targetUserId: string | null; cycle: { id: string; weekLabel: string; createdAt: Date } }>) {
  return {
    groupMember: { findMany: vi.fn(async () => [{ groupId: "g1" }]) },
    feedback: {
      findMany: vi.fn(async () => feedbacks),
    },
  } as unknown as PrismaClient;
}

describe("getStudentDashboardData", () => {
  it("returns null projection and empty trend when there is no REVIEWED feedback yet", async () => {
    const db = fakeDb([]);
    const result = await getStudentDashboardData(db, "student-1");
    expect(result).toEqual({ trend: [], projectedFinalGrade: null });
  });

  it("computes the projection as a simple mean of all visible scores", async () => {
    const db = fakeDb([
      { score: 8, targetUserId: null, cycle: { id: "c1", weekLabel: "W1", createdAt: new Date("2026-08-01") } },
      { score: 6, targetUserId: "student-1", cycle: { id: "c1", weekLabel: "W1", createdAt: new Date("2026-08-01") } },
      { score: 10, targetUserId: null, cycle: { id: "c2", weekLabel: "W2", createdAt: new Date("2026-08-08") } },
    ]);

    const result = await getStudentDashboardData(db, "student-1");

    expect(result.projectedFinalGrade).toBeCloseTo((8 + 6 + 10) / 3);
  });

  it("groups group/individual scores per cycle for the trend, preserving cycle order", async () => {
    const db = fakeDb([
      { score: 8, targetUserId: null, cycle: { id: "c1", weekLabel: "W1", createdAt: new Date("2026-08-01") } },
      { score: 6, targetUserId: "student-1", cycle: { id: "c1", weekLabel: "W1", createdAt: new Date("2026-08-01") } },
      { score: 10, targetUserId: null, cycle: { id: "c2", weekLabel: "W2", createdAt: new Date("2026-08-08") } },
    ]);

    const result = await getStudentDashboardData(db, "student-1");

    expect(result.trend).toEqual([
      { cycleId: "c1", weekLabel: "W1", groupScore: 8, individualScore: 6 },
      { cycleId: "c2", weekLabel: "W2", groupScore: 10, individualScore: null },
    ]);
  });

  it("only counts REVIEWED cycles (query is scoped accordingly)", async () => {
    const db = fakeDb([]);
    await getStudentDashboardData(db, "student-1");

    const call = (db.feedback.findMany as any).mock.calls[0][0];
    expect(call.where.AND).toContainEqual({ cycle: { status: "REVIEWED" } });
  });
});
