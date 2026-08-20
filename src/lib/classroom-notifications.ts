import type { PrismaClient } from "@prisma/client";
import type { ClassroomClient } from "@/lib/classroom-client";

export type NotifyOutcome =
  | { status: "sent" }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

/**
 * Notifies group members of a new/updated group Feedback via a Classroom
 * announcement scoped to just that group's members (individualStudentsOptions),
 * not the whole class. Never throws: a failure here must not fail the
 * feedback save that triggered it (per the principle carried over from the
 * original #17, even though #24 replaces it with a mechanism that actually
 * works).
 */
export async function notifyGroupFeedback(
  db: PrismaClient,
  client: ClassroomClient | null,
  cycleId: string,
  groupId: string,
): Promise<NotifyOutcome> {
  if (!client) return { status: "skipped", reason: "No Classroom access token available." };

  const [cycle, members] = await Promise.all([
    db.feedbackCycle.findUnique({
      where: { id: cycleId },
      select: { weekLabel: true, group: { select: { courseId: true } } },
    }),
    db.groupMember.findMany({ where: { groupId }, select: { user: { select: { googleId: true } } } }),
  ]);
  if (!cycle) return { status: "skipped", reason: "Cycle not found." };

  const studentIds = members.map((m) => m.user.googleId);
  if (studentIds.length === 0) return { status: "skipped", reason: "No group members to notify." };

  try {
    await client.createAnnouncement(
      cycle.group.courseId,
      `Nuovo feedback di gruppo disponibile per ${cycle.weekLabel}.`,
      studentIds,
    );
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

/** Same idea as notifyGroupFeedback, scoped to just the one target student. */
export async function notifyIndividualFeedback(
  db: PrismaClient,
  client: ClassroomClient | null,
  cycleId: string,
  targetUserId: string,
): Promise<NotifyOutcome> {
  if (!client) return { status: "skipped", reason: "No Classroom access token available." };

  const [cycle, targetUser] = await Promise.all([
    db.feedbackCycle.findUnique({
      where: { id: cycleId },
      select: { weekLabel: true, group: { select: { courseId: true } } },
    }),
    db.user.findUnique({ where: { id: targetUserId }, select: { googleId: true } }),
  ]);
  if (!cycle || !targetUser) return { status: "skipped", reason: "Cycle or target user not found." };

  try {
    await client.createAnnouncement(
      cycle.group.courseId,
      `Hai ricevuto un nuovo feedback per ${cycle.weekLabel}.`,
      [targetUser.googleId],
    );
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}
