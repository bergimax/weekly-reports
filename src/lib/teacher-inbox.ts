import type { PrismaClient } from "@prisma/client";

export type InboxThread = {
  feedbackId: string;
  groupId: string;
  groupName: string;
  targetUserId: string | null;
  targetUserName: string | null;
  lastMessage: { body: string; authorId: string; authorName: string; createdAt: Date } | null;
  messageCount: number;
  /**
   * Explicit rule the issue asked for: a thread needs the teacher's
   * attention when the most recent message wasn't posted by the teacher
   * themselves -- i.e. someone (the student, in practice) replied and the
   * teacher hasn't answered back yet.
   */
  needsAttention: boolean;
};

export async function getTeacherInboxThreads(
  db: PrismaClient,
  teacherId: string,
): Promise<InboxThread[]> {
  const feedbacks = await db.feedback.findMany({
    where: { teacherId, thread: { some: {} } },
    select: {
      id: true,
      targetUserId: true,
      targetUser: { select: { name: true } },
      cycle: { select: { group: { select: { id: true, name: true } } } },
      thread: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          body: true,
          authorId: true,
          createdAt: true,
          author: { select: { name: true } },
        },
      },
      _count: { select: { thread: true } },
    },
  });

  const threads: InboxThread[] = feedbacks.map((f) => {
    const last = f.thread[0] ?? null;
    return {
      feedbackId: f.id,
      groupId: f.cycle.group.id,
      groupName: f.cycle.group.name,
      targetUserId: f.targetUserId,
      targetUserName: f.targetUser?.name ?? null,
      lastMessage: last
        ? {
            body: last.body,
            authorId: last.authorId,
            authorName: last.author.name,
            createdAt: last.createdAt,
          }
        : null,
      messageCount: f._count.thread,
      needsAttention: last !== null && last.authorId !== teacherId,
    };
  });

  return threads.sort((a, b) => {
    if (a.needsAttention !== b.needsAttention) return a.needsAttention ? -1 : 1;
    const aTime = a.lastMessage?.createdAt.getTime() ?? 0;
    const bTime = b.lastMessage?.createdAt.getTime() ?? 0;
    return bTime - aTime;
  });
}

export function groupThreadsByGroup(
  threads: InboxThread[],
): Array<{ groupId: string; groupName: string; threads: InboxThread[] }> {
  const byGroup = new Map<string, { groupId: string; groupName: string; threads: InboxThread[] }>();
  for (const thread of threads) {
    const existing = byGroup.get(thread.groupId);
    if (existing) {
      existing.threads.push(thread);
    } else {
      byGroup.set(thread.groupId, {
        groupId: thread.groupId,
        groupName: thread.groupName,
        threads: [thread],
      });
    }
  }
  return [...byGroup.values()];
}
