import type { PrismaClient } from "@prisma/client";

export type StudentFeedbackItem = {
  feedbackId: string;
  score: number;
  comment: string;
};

export type StudentFeedbackView = {
  groupFeedback: StudentFeedbackItem | null;
  individualFeedback: StudentFeedbackItem | null;
};

/**
 * The only two things a student may ever see for a cycle: the group
 * Feedback (shared with the rest of the group) and their own individual
 * Feedback -- never another member's individual Feedback. This is the rule
 * #14's acceptance criteria describe directly; #16 is expected to centralize
 * it as a reusable filter layer, this is a correctly-scoped query in the
 * meantime, not a shortcut around the rule itself.
 */
export async function loadStudentFeedbackView(
  db: PrismaClient,
  cycleId: string,
  studentId: string,
): Promise<StudentFeedbackView> {
  const [groupFeedback, individualFeedback] = await Promise.all([
    db.feedback.findFirst({
      where: { cycleId, targetUserId: null },
      select: { id: true, score: true, comment: true },
    }),
    db.feedback.findFirst({
      where: { cycleId, targetUserId: studentId },
      select: { id: true, score: true, comment: true },
    }),
  ]);

  return {
    groupFeedback: groupFeedback
      ? { feedbackId: groupFeedback.id, score: groupFeedback.score, comment: groupFeedback.comment }
      : null,
    individualFeedback: individualFeedback
      ? {
          feedbackId: individualFeedback.id,
          score: individualFeedback.score,
          comment: individualFeedback.comment,
        }
      : null,
  };
}

export type FeedbackAccessContext = {
  role: "TEACHER" | "STUDENT";
  userId: string;
};

/**
 * Group feedback (targetUserId null) is readable by any member of the
 * group -- membership itself is already checked by requireGroupMembership
 * before this runs. Individual feedback is readable only by its target
 * student (or a TEACHER, who bypasses every check per #4's model).
 */
export function canAccessFeedback(
  context: FeedbackAccessContext,
  feedback: { targetUserId: string | null },
): boolean {
  if (context.role === "TEACHER") return true;
  if (feedback.targetUserId === null) return true;
  return feedback.targetUserId === context.userId;
}

export type FeedbackAccessInfo = { groupId: string; targetUserId: string | null } | null;

/** Looks up what's needed to authorize access to a Feedback's message thread. */
export async function getFeedbackAccessInfo(
  db: PrismaClient,
  feedbackId: string,
): Promise<FeedbackAccessInfo> {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { targetUserId: true, cycle: { select: { groupId: true } } },
  });
  if (!feedback) return null;
  return { groupId: feedback.cycle.groupId, targetUserId: feedback.targetUserId };
}
