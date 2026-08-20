import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type {
  ClassroomClient,
  ClassroomCourse,
  ClassroomStudent,
  ClassroomTeacher,
} from "@/lib/classroom-client";
import { syncClassroom } from "@/lib/classroom-sync";

function fakeClassroomClient(
  courses: ClassroomCourse[],
  studentsByCourse: Record<string, ClassroomStudent[] | Error>,
  teachersByCourse: Record<string, ClassroomTeacher[]> = {},
): ClassroomClient {
  return {
    listCourses: vi.fn(async () => courses),
    listStudents: vi.fn(async (courseId: string) => {
      const entry = studentsByCourse[courseId] ?? [];
      if (entry instanceof Error) throw entry;
      return entry;
    }),
    listTeachers: vi.fn(async (courseId: string) => teachersByCourse[courseId] ?? []),
    createAnnouncement: vi.fn(async () => {}),
  };
}

function fakePrisma() {
  const courses = new Map<string, { id: string; classroomCourseId: string; name: string }>();
  const users = new Map<
    string,
    { id: string; googleId: string; email: string; name: string; role: string; taughtCourseIds: Set<string> }
  >();
  const courseMembers = new Set<string>(); // `${courseId}:${userId}`
  let nextId = 1;

  return {
    courses,
    users,
    courseMembers,
    db: {
      course: {
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const existing = courses.get(where.classroomCourseId);
          const row = existing
            ? { ...existing, ...update }
            : { id: `course-${nextId++}`, ...create };
          courses.set(where.classroomCourseId, row);
          return row;
        }),
      },
      user: {
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const existing = users.get(where.googleId);
          const connectId = update?.taughtCourses?.connect?.id ?? create?.taughtCourses?.connect?.id;
          const row = existing
            ? { ...existing, ...update, taughtCourseIds: existing.taughtCourseIds }
            : { id: `user-${nextId++}`, ...create, taughtCourseIds: new Set<string>() };
          delete (row as any).taughtCourses;
          if (connectId) row.taughtCourseIds.add(connectId);
          users.set(where.googleId, row);
          return row;
        }),
      },
      courseMember: {
        upsert: vi.fn(async ({ where }: any) => {
          courseMembers.add(`${where.courseId_userId.courseId}:${where.courseId_userId.userId}`);
          return {};
        }),
      },
    } as unknown as PrismaClient,
  };
}

describe("syncClassroom", () => {
  it("upserts courses, students, and their CourseMember roster entry", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      {
        c1: [
          { profile: { id: "s1", emailAddress: "s1@example.com", name: { fullName: "Student One" } } },
        ],
      },
    );
    const { db, courses, users, courseMembers } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result).toEqual({ coursesSynced: 1, studentsSynced: 1, teachersSynced: 0, errors: [] });
    expect(courses.get("c1")).toMatchObject({ name: "Course 1" });
    expect(users.get("s1")).toMatchObject({ email: "s1@example.com", role: "STUDENT" });
    expect(courseMembers.has(`${courses.get("c1")!.id}:${users.get("s1")!.id}`)).toBe(true);
  });

  it("upserts teachers with role TEACHER and connects them to the course", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      {},
      { c1: [{ profile: { id: "t1", emailAddress: "t1@example.com", name: { fullName: "Teacher One" } } }] },
    );
    const { db, courses, users } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result.teachersSynced).toBe(1);
    const teacher = users.get("t1");
    expect(teacher).toMatchObject({ email: "t1@example.com", role: "TEACHER" });
    expect(teacher!.taughtCourseIds.has(courses.get("c1")!.id)).toBe(true);
  });

  it("does not create duplicates on repeated syncs (upsert semantics)", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      { c1: [{ profile: { id: "s1", emailAddress: "s1@example.com", name: { fullName: "Student One" } } }] },
      { c1: [{ profile: { id: "t1", emailAddress: "t1@example.com", name: { fullName: "Teacher One" } } }] },
    );
    const { db, courses, users, courseMembers } = fakePrisma();

    await syncClassroom(client, db);
    await syncClassroom(client, db);

    expect(courses.size).toBe(1);
    expect(users.size).toBe(2);
    expect(courseMembers.size).toBe(1);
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
      listTeachers: vi.fn(),
      createAnnouncement: vi.fn(),
    };
    const { db } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result.coursesSynced).toBe(0);
    expect(result.errors[0].message).toContain("network down");
  });

  it("skips students and teachers with no email instead of failing the whole course", async () => {
    const client = fakeClassroomClient(
      [{ id: "c1", name: "Course 1" }],
      { c1: [{ profile: { id: "s1" } }] },
      { c1: [{ profile: { id: "t1" } }] },
    );
    const { db, users } = fakePrisma();

    const result = await syncClassroom(client, db);

    expect(result.studentsSynced).toBe(0);
    expect(result.teachersSynced).toBe(0);
    expect(result.errors).toHaveLength(0);
    expect(users.size).toBe(0);
  });
});
