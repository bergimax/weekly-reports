import type { PrismaClient } from "@prisma/client";
import { buildConvertedObjectPath } from "@/lib/pdf-conversion";

export type ReviewMember = {
  userId: string;
  name: string;
  email: string;
  hasIndividualFeedback: boolean;
  individualFeedback: { score: number; comment: string } | null;
};

export type ReviewScreenData = {
  cycleId: string;
  groupId: string;
  groupName: string;
  weekLabel: string;
  pdfObjectPath: string | null;
  groupFeedback: { score: number; comment: string } | null;
  members: ReviewMember[];
};

export async function getLatestCycleForGroup(
  db: PrismaClient,
  groupId: string,
): Promise<{ id: string } | null> {
  return db.feedbackCycle.findFirst({
    where: { groupId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
}

export async function loadReviewScreenData(
  db: PrismaClient,
  cycleId: string,
): Promise<ReviewScreenData | null> {
  const cycle = await db.feedbackCycle.findUnique({
    where: { id: cycleId },
    select: {
      id: true,
      weekLabel: true,
      group: {
        select: {
          id: true,
          name: true,
          members: {
            select: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
      submission: { select: { fileUrl: true, fileType: true } },
      feedbacks: { select: { targetUserId: true, score: true, comment: true } },
    },
  });
  if (!cycle) return null;

  const pdfObjectPath = cycle.submission
    ? cycle.submission.fileType === "PDF"
      ? cycle.submission.fileUrl
      : buildConvertedObjectPath(cycleId)
    : null;

  const feedbackByTarget = new Map(
    cycle.feedbacks.map((f) => [f.targetUserId, { score: f.score, comment: f.comment }]),
  );

  const members: ReviewMember[] = cycle.group.members.map(({ user }) => {
    const individualFeedback = feedbackByTarget.get(user.id) ?? null;
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      hasIndividualFeedback: individualFeedback !== null,
      individualFeedback,
    };
  });

  return {
    cycleId: cycle.id,
    groupId: cycle.group.id,
    groupName: cycle.group.name,
    weekLabel: cycle.weekLabel,
    pdfObjectPath,
    groupFeedback: feedbackByTarget.get(null) ?? null,
    members,
  };
}
