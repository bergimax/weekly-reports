import type { Group, PrismaClient } from "@prisma/client";

export type RosterEntry = { userId: string; name: string; email: string };

export type GroupWithMembers = {
  id: string;
  name: string;
  members: RosterEntry[];
};

export async function getTeacherCourses(db: PrismaClient, teacherId: string) {
  return db.course.findMany({
    where: { teachers: { some: { id: teacherId } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/** The course's student roster, from CourseMember (populated by classroom-sync, #5/#20). */
export async function getCourseRoster(db: PrismaClient, courseId: string): Promise<RosterEntry[]> {
  const members = await db.courseMember.findMany({
    where: { courseId },
    select: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { user: { name: "asc" } },
  });
  return members.map((m) => ({ userId: m.user.id, name: m.user.name, email: m.user.email }));
}

export async function getCourseGroupsWithMembers(
  db: PrismaClient,
  courseId: string,
): Promise<GroupWithMembers[]> {
  const groups = await db.group.findMany({
    where: { courseId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      members: {
        select: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { user: { name: "asc" } },
      },
    },
  });

  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    members: g.members.map((m) => ({ userId: m.user.id, name: m.user.name, email: m.user.email })),
  }));
}

export async function createGroup(db: PrismaClient, courseId: string, name: string): Promise<Group> {
  return db.group.create({ data: { courseId, name } });
}

/** Idempotent: adding an already-added member is a no-op, not an error. */
export async function addGroupMember(db: PrismaClient, groupId: string, userId: string): Promise<void> {
  await db.groupMember.upsert({
    where: { groupId_userId: { groupId, userId } },
    create: { groupId, userId },
    update: {},
  });
}

export async function removeGroupMember(db: PrismaClient, groupId: string, userId: string): Promise<void> {
  await db.groupMember.deleteMany({ where: { groupId, userId } });
}
