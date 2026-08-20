import type { Feedback, PrismaClient } from "@prisma/client";

export type FeedbackInput = {
  cycleId: string;
  teacherId: string;
  score: number;
  comment: string;
};

/**
 * Creates or updates the group Feedback (targetUserId = null) for a cycle.
 *
 * Can't use Prisma's upsert-by-compound-unique here: Postgres unique
 * constraints don't dedupe NULLs (NULL <> NULL), so Prisma's generated
 * compound-unique input for (cycleId, targetUserId) correctly refuses
 * `targetUserId: null` at the type level -- this is the same gap flagged
 * on #2. A partial unique index (see the add_group_feedback_unique_index
 * migration) makes "one group Feedback per cycle" an actual DB constraint;
 * application code still does find-then-branch below, so a concurrent
 * double-save now fails loudly (constraint violation) instead of silently
 * creating two group-feedback rows for the same cycle.
 */
export async function upsertGroupFeedback(db: PrismaClient, input: FeedbackInput): Promise<Feedback> {
  const existing = await db.feedback.findFirst({
    where: { cycleId: input.cycleId, targetUserId: null },
  });

  const feedback = existing
    ? await db.feedback.update({
        where: { id: existing.id },
        data: { teacherId: input.teacherId, score: input.score, comment: input.comment },
      })
    : await db.feedback.create({
        data: {
          cycleId: input.cycleId,
          teacherId: input.teacherId,
          targetUserId: null,
          score: input.score,
          comment: input.comment,
        },
      });

  await refreshCycleStatus(db, input.cycleId);
  return feedback;
}

export type IndividualFeedbackInput = FeedbackInput & { targetUserId: string };

/**
 * Creates or updates the individual Feedback for one student on a cycle.
 * One Feedback per (cycle, student), enforced by the same unique index.
 */
export async function upsertIndividualFeedback(
  db: PrismaClient,
  input: IndividualFeedbackInput,
): Promise<Feedback> {
  const feedback = await db.feedback.upsert({
    where: {
      cycleId_targetUserId: { cycleId: input.cycleId, targetUserId: input.targetUserId },
    },
    create: {
      cycleId: input.cycleId,
      teacherId: input.teacherId,
      targetUserId: input.targetUserId,
      score: input.score,
      comment: input.comment,
    },
    update: {
      teacherId: input.teacherId,
      score: input.score,
      comment: input.comment,
    },
  });
  await refreshCycleStatus(db, input.cycleId);
  return feedback;
}

/**
 * REVIEWED requires the group Feedback AND an individual Feedback for every
 * member of the cycle's group -- not just the group feedback alone. This is
 * the explicit rule #10/#11 asked to define: "valutato" (green) means the
 * whole review is done, group and every individual, not partially done.
 */
export async function isCycleFullyReviewed(db: PrismaClient, cycleId: string): Promise<boolean> {
  const cycle = await db.feedbackCycle.findUnique({
    where: { id: cycleId },
    select: { groupId: true },
  });
  if (!cycle) return false;

  const [groupFeedback, members] = await Promise.all([
    db.feedback.findFirst({
      where: { cycleId, targetUserId: null },
    }),
    db.groupMember.findMany({
      where: { groupId: cycle.groupId },
      select: { userId: true },
    }),
  ]);

  if (!groupFeedback) return false;
  if (members.length === 0) return true;

  const individualFeedbacks = await db.feedback.findMany({
    where: {
      cycleId,
      targetUserId: { in: members.map((m) => m.userId) },
    },
    select: { targetUserId: true },
  });
  const reviewedUserIds = new Set(individualFeedbacks.map((f) => f.targetUserId));

  return members.every((m) => reviewedUserIds.has(m.userId));
}

/**
 * Called after every group/individual Feedback save. A save only ever
 * happens once a submission exists, so the status after a save is always
 * SUBMITTED or REVIEWED -- never back down to PENDING here.
 */
export async function refreshCycleStatus(db: PrismaClient, cycleId: string): Promise<void> {
  const fullyReviewed = await isCycleFullyReviewed(db, cycleId);
  await db.feedbackCycle.update({
    where: { id: cycleId },
    data: { status: fullyReviewed ? "REVIEWED" : "SUBMITTED" },
  });
}
