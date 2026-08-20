"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authorization";
import { upsertGroupFeedback, upsertIndividualFeedback } from "@/lib/feedback";
import { notifyGroupFeedback, notifyIndividualFeedback } from "@/lib/classroom-notifications";
import { createClassroomClient } from "@/lib/classroom-client";
import { getAccessTokenInServerAction } from "@/lib/server-action-session";
import { prisma } from "@/lib/prisma";

function readFeedbackFields(formData: FormData) {
  return {
    cycleId: String(formData.get("cycleId")),
    groupId: String(formData.get("groupId")),
    score: Number(formData.get("score")),
    comment: String(formData.get("comment") ?? ""),
  };
}

async function getClassroomClientForNotification() {
  const accessToken = await getAccessTokenInServerAction();
  return accessToken ? createClassroomClient(accessToken) : null;
}

export async function saveGroupFeedbackAction(formData: FormData) {
  const session = await requireRole("TEACHER");
  const { cycleId, groupId, score, comment } = readFeedbackFields(formData);

  await upsertGroupFeedback(prisma, {
    cycleId,
    teacherId: session.user!.id!,
    score,
    comment,
  });

  // #24: best-effort notification, never blocks/fails the save above.
  await notifyGroupFeedback(prisma, await getClassroomClientForNotification(), cycleId, groupId);

  revalidatePath(`/groups/${groupId}`);
}

export async function saveIndividualFeedbackAction(formData: FormData) {
  const session = await requireRole("TEACHER");
  const { cycleId, groupId, score, comment } = readFeedbackFields(formData);
  const targetUserId = String(formData.get("targetUserId"));

  await upsertIndividualFeedback(prisma, {
    cycleId,
    teacherId: session.user!.id!,
    targetUserId,
    score,
    comment,
  });

  await notifyIndividualFeedback(prisma, await getClassroomClientForNotification(), cycleId, targetUserId);

  revalidatePath(`/groups/${groupId}`);
}
