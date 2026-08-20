"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authorization";
import { upsertGroupFeedback, upsertIndividualFeedback } from "@/lib/feedback";
import { prisma } from "@/lib/prisma";

function readFeedbackFields(formData: FormData) {
  return {
    cycleId: String(formData.get("cycleId")),
    groupId: String(formData.get("groupId")),
    score: Number(formData.get("score")),
    comment: String(formData.get("comment") ?? ""),
  };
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

  revalidatePath(`/groups/${groupId}`);
}
