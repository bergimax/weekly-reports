import type { CycleStatus, PrismaClient } from "@prisma/client";

/**
 * Traffic-light status per group, derived from its most recent
 * FeedbackCycle (by createdAt). A 4th state, NO_CYCLE, is the explicit,
 * chosen behavior for a group that has no FeedbackCycle yet (rather than
 * defaulting it to e.g. PENDING, which would misleadingly imply a cycle
 * exists and is just waiting on a submission).
 */
export type GroupStatus = CycleStatus | "NO_CYCLE";

export type GroupOverview = {
  id: string;
  name: string;
  courseName: string;
  status: GroupStatus;
};

export async function getTeacherGroupsOverview(
  db: PrismaClient,
  teacherId: string,
): Promise<GroupOverview[]> {
  const groups = await db.group.findMany({
    where: { course: { teachers: { some: { id: teacherId } } } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      course: { select: { name: true } },
      cycles: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true },
      },
    },
  });

  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    courseName: group.course.name,
    status: group.cycles[0]?.status ?? "NO_CYCLE",
  }));
}
