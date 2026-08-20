import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { ClassroomClient, ClassroomCourse, ClassroomStudent } from "@/lib/classroom-client";
import { syncClassroom } from "@/lib/classroom-sync";

function fakeClassroomClient(
  courses: ClassroomCourse[],
  studentsByCourse: Record<string, ClassroomStudent[] | Error>,
): ClassroomClient {
  return {
    listCourses: vi.fn(async () => courses),
    listStudents: vi.fn(async (courseId: string) => {
      const entry = studentsByCourse[courseId] ?? [];
      if (entry instanceof Error) throw entry;
      return entry;
    }),
  };
}

function fakePrisma() {
  const courses = new Map<string, { classroomCourseId: string; name: string }>();
  const users = new Map<string, { googleId: string; email: string; name: string; role: string }>();

  return {
    courses,
    users,
    db: {
      course: {
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const existing = courses.get(where.classroomCourseId);
          const row = existing ? { ...existing, ...update } : { ...create };
          courses.set(where.classroomCourseId, row);
          return row;
        }),
      },
      user: {
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const existing = users.get(where.googleId);
          const row = existing ? { ...existing, ...update } : { ...create };
          users.set(where.googleId, row);
          return row;
        }),
      },
    } as unknown as PrismaClient,
  };
}

describe("syncClassroom", () => {
  it("upserts courses and students", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      {
        c1: [
          { profile: { id: "s1", emailAddress: "s1@example.com", name: { fullName: "Student One" } } },
        ],
      },
    );
    const { db, courses, users } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result).toEqual({ coursesSynced: 1, studentsSynced: 1, errors: [] });
    expect(courses.get("c1")).toMatchObject({ name: "Course 1" });
    expect(users.get("s1")).toMatchObject({ email: "s1@example.com", role: "STUDENT" });
  });

  it("does not create duplicates on repeated syncs (upsert semantics)", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      { c1: [{ profile: { id: "s1", emailAddress: "s1@example.com", name: { fullName: "Student One" } } }] },
    );
    const { db, courses, users } = fakePrisma();

    await syncClassroom(client, db);
    await syncClassroom(client, db);

    expect(courses.size).toBe(1);
    expect(users.size).toBe(1);
  });

  it("continues syncing other courses when one course's roster fails (partial failure)", async () => {
    const client = fakeClassroomClient(
      [
        { id: "bad", name: "Inaccessible course" },
        { id: "good", name: "Good course" },
      ],
      {
        bad: new Error("403 forbidden"),
        good: [{ profile: { id: "s2", emailAddress: "s2@example.com", name: { fullName: "Student Two" } } }],
      },
    );
    const { db, courses, users } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result.coursesSynced).toBe(2); // both course rows upserted before their roster fetch
    expect(result.studentsSynced).toBe(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ courseId: "bad", message: expect.stringContaining("403") });
    expect(courses.has("good")).toBe(true);
    expect(users.has("s2")).toBe(true);
  });

  it("reports a readable error and returns early if listing courses itself fails", async () => {
    const client: ClassroomClient = {
      listCourses: vi.fn(async () => {
        throw new Error("network down");
      }),
      listStudents: vi.fn(),
    };
    const { db } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result.coursesSynced).toBe(0);
    expect(result.errors[0].message).toContain("network down");
  });

  it("skips students with no email instead of failing the whole course", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      { c1: [{ profile: { id: "s1" } }] },
    );
    const { db, users } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result.studentsSynced).toBe(0);
    expect(result.errors).toHaveLength(0);
    expect(users.size).toBe(0);
  });
});
