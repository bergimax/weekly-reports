import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  addGroupMember,
  createGroup,
  getCourseGroupsWithMembers,
  getCourseRoster,
  getTeacherCourses,
  removeGroupMember,
} from "@/lib/group-management";

describe("getTeacherCourses", () => {
  it("scopes to courses the teacher is connected to", async () => {
    const findMany = vi.fn(async () => [{ id: "c1", name: "Course 1" }]);
    const db = { course: { findMany } } as unknown as PrismaClient;

    const result = await getTeacherCourses(db, "teacher-1");

    expect(result).toEqual([{ id: "c1", name: "Course 1" }]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teachers: { some: { id: "teacher-1" } } } }),
    );
  });
});

describe("getCourseRoster", () => {
  it("maps CourseMember rows to a flat roster", async () => {
    const db = {
      courseMember: {
        findMany: vi.fn(async () => [
          { user: { id: "u1", name: "Alice", email: "alice@example.com" } },
        ]),
      },
    } as unknown as PrismaClient;

    await expect(getCourseRoster(db, "c1")).resolves.toEqual([
      { userId: "u1", name: "Alice", email: "alice@example.com" },
    ]);
  });
});

describe("getCourseGroupsWithMembers", () => {
  it("maps groups and their members", async () => {
    const db = {
      group: {
        findMany: vi.fn(async () => [
          {
            id: "g1",
            name: "Group 1",
            members: [{ user: { id: "u1", name: "Alice", email: "alice@example.com" } }],
          },
        ]),
      },
    } as unknown as PrismaClient;

    await expect(getCourseGroupsWithMembers(db, "c1")).resolves.toEqual([
      {
        id: "g1",
        name: "Group 1",
        members: [{ userId: "u1", name: "Alice", email: "alice@example.com" }],
      },
    ]);
  });
});

describe("createGroup", () => {
  it("creates a Group scoped to the course", async () => {
    const create = vi.fn(async ({ data }: any) => ({ id: "g1", ...data }));
    const db = { group: { create } } as unknown as PrismaClient;

    await createGroup(db, "c1", "New Group");

    expect(create).toHaveBeenCalledWith({ data: { courseId: "c1", name: "New Group" } });
  });
});

describe("addGroupMember / removeGroupMember", () => {
  it("addGroupMember upserts (idempotent on a repeat add)", async () => {
    const upsert = vi.fn(async () => ({}));
    const db = { groupMember: { upsert } } as unknown as PrismaClient;

    await addGroupMember(db, "g1", "u1");

    expect(upsert).toHaveBeenCalledWith({
      where: { groupId_userId: { groupId: "g1", userId: "u1" } },
      create: { groupId: "g1", userId: "u1" },
      update: {},
    });
  });

  it("removeGroupMember deletes the GroupMember row", async () => {
    const deleteMany = vi.fn(async () => ({ count: 1 }));
    const db = { groupMember: { deleteMany } } as unknown as PrismaClient;

    await removeGroupMember(db, "g1", "u1");

    expect(deleteMany).toHaveBeenCalledWith({ where: { groupId: "g1", userId: "u1" } });
  });
});
