import type { Prisma, PrismaClient, Role } from "@prisma/client";

export type AccessUser = { id: string; role: Role };

/**
 * A Prisma `where` filter for the Feedback model, scoped to what the given
 * user is allowed to see:
 * - TEACHER: everything (course-level scoping not yet implemented, per the
 *   open note on #2/#4; would narrow this further once it exists).
 * - STUDENT: group feedback (targetUserId = null) for their own groups,
 *   plus their own individual feedback -- never another member's.
 *
 * This is the data layer, not the route gate (#4) -- apply it to any
 * Feedback (or Feedback-derived, e.g. Message) query regardless of which
 * route/caller runs it, so a query is safe even if the entry-point
 * authorization is missing or wrong somewhere.
 */
export async function buildFeedbackAccessFilter(
  db: PrismaClient,
  user: AccessUser,
): Promise<Prisma.FeedbackWhereInput> {
  if (user.role === "TEACHER") {
    return {};
  }

  const memberships = await db.groupMember.findMany({
    where: { userId: user.id },
    select: { groupId: true },
  });
  const groupIds = memberships.map((m) => m.groupId);

  return {
    OR: [
      { targetUserId: null, cycle: { groupId: { in: groupIds } } },
      { targetUserId: user.id },
    ],
  };
}

export async function findAccessibleFeedback(
  db: PrismaClient,
  user: AccessUser,
  where: Prisma.FeedbackWhereInput = {},
) {
  const accessFilter = await buildFeedbackAccessFilter(db, user);
  return db.feedback.findMany({ where: { AND: [accessFilter, where] } });
}

export async function findAccessibleFeedbackById(db: PrismaClient, user: AccessUser, feedbackId: string) {
  const accessFilter = await buildFeedbackAccessFilter(db, user);
  return db.feedback.findFirst({ where: { AND: [accessFilter, { id: feedbackId }] } });
}

/**
 * Closes the indirect path: Message has no privacy rule of its own, it's
 * only ever visible through the Feedback it belongs to. Checking
 * accessibility of that Feedback first means a Message thread for
 * someone else's individual feedback returns nothing, even if a caller
 * queried Message directly instead of going through Feedback.
 */
export async function findAccessibleMessages(db: PrismaClient, user: AccessUser, feedbackId: string) {
  const feedback = await findAccessibleFeedbackById(db, user, feedbackId);
  if (!feedback) return [];
  return db.message.findMany({
    where: { feedbackId },
    orderBy: { createdAt: "asc" },
    select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } } },
  });
}
