import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { getTeacherGroupsOverview } from "@/lib/teacher-dashboard";

function fakeDb(groups: any[]) {
  return {
    group: {
      findMany: vi.fn(async (_args: any) => groups),
    },
  } as unknown as PrismaClient;
}

describe("getTeacherGroupsOverview", () => {
  it("maps each group's latest cycle status", async () => {
    const db = fakeDb([
      { id: "g1", name: "Group 1", course: { name: "Course A" }, cycles: [{ status: "PENDING" }] },
      { id: "g2", name: "Group 2", course: { name: "Course A" }, cycles: [{ status: "SUBMITTED" }] },
      { id: "g3", name: "Group 3", course: { name: "Course A" }, cycles: [{ status: "REVIEWED" }] },
    ]);

    const result = await getTeacherGroupsOverview(db, "teacher-1");

    expect(result).toEqual([
      { id: "g1", name: "Group 1", courseName: "Course A", status: "PENDING" },
      { id: "g2", name: "Group 2", courseName: "Course A", status: "SUBMITTED" },
      { id: "g3", name: "Group 3", courseName: "Course A", status: "REVIEWED" },
    ]);
  });

  it("uses the explicit NO_CYCLE status for a group with no FeedbackCycle yet", async () => {
    const db = fakeDb([{ id: "g1", name: "Group 1", course: { name: "Course A" }, cycles: [] }]);

    const result = await getTeacherGroupsOverview(db, "teacher-1");

    expect(result[0].status).toBe("NO_CYCLE");
  });

  it("scopes the query to groups whose course belongs to the given teacher", async () => {
    const db = fakeDb([]);
    await getTeacherGroupsOverview(db, "teacher-1");

    expect(db.group.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { course: { teachers: { some: { id: "teacher-1" } } } },
      }),
    );
  });

  it("asks Prisma for only the most recent cycle per group", async () => {
    const db = fakeDb([]);
    await getTeacherGroupsOverview(db, "teacher-1");

    const call = (db.group.findMany as any).mock.calls[0][0];
    expect(call.select.cycles).toMatchObject({
      orderBy: { createdAt: "desc" },
      take: 1,
    });
  });
});
