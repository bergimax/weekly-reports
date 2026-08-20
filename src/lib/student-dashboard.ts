import type { PrismaClient } from "@prisma/client";
import { buildFeedbackAccessFilter } from "@/lib/feedback-access";

export type TrendPoint = {
  cycleId: string;
  weekLabel: string;
  groupScore: number | null;
  individualScore: number | null;
};

export type StudentDashboardData = {
  trend: TrendPoint[];
  projectedFinalGrade: number | null;
};

/**
 * Projection formula (explicit decision on #23, replacing #12's undefined
 * "media semplice, da definire"): simple arithmetic mean of Feedback.score
 * across every REVIEWED cycle's feedback (group + individual) visible to
 * the student -- reusing #16's privacy filter, not a separate rule. Cycles
 * with no feedback yet, or not yet REVIEWED, don't count toward the
 * average.
 */
export async function getStudentDashboardData(
  db: PrismaClient,
  studentId: string,
): Promise<StudentDashboardData> {
  const accessFilter = await buildFeedbackAccessFilter(db, { id: studentId, role: "STUDENT" });

  const feedbacks = await db.feedback.findMany({
    where: { AND: [accessFilter, { cycle: { status: "REVIEWED" } }] },
    select: {
      score: true,
      targetUserId: true,
      cycle: { select: { id: true, weekLabel: true, createdAt: true } },
    },
    orderBy: { cycle: { createdAt: "asc" } },
  });

  const byCycle = new Map<string, TrendPoint>();
  for (const feedback of feedbacks) {
    const point = byCycle.get(feedback.cycle.id) ?? {
      cycleId: feedback.cycle.id,
      weekLabel: feedback.cycle.weekLabel,
      groupScore: null,
      individualScore: null,
    };
    if (feedback.targetUserId === null) {
      point.groupScore = feedback.score;
    } else {
      point.individualScore = feedback.score;
    }
    byCycle.set(feedback.cycle.id, point);
  }

  const allScores = feedbacks.map((f) => f.score);
  const projectedFinalGrade =
    allScores.length > 0 ? allScores.reduce((sum, s) => sum + s, 0) / allScores.length : null;

  return { trend: [...byCycle.values()], projectedFinalGrade };
}
