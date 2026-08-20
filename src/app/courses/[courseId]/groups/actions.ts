"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authorization";
import { addGroupMember, createGroup, removeGroupMember } from "@/lib/group-management";
import { prisma } from "@/lib/prisma";

export async function createGroupAction(formData: FormData) {
  await requireRole("TEACHER");
  const courseId = String(formData.get("courseId"));
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  await createGroup(prisma, courseId, name);
  revalidatePath(`/courses/${courseId}/groups`);
}

export async function addGroupMemberAction(formData: FormData) {
  await requireRole("TEACHER");
  const courseId = String(formData.get("courseId"));
  const groupId = String(formData.get("groupId"));
  const userId = String(formData.get("userId"));

  await addGroupMember(prisma, groupId, userId);
  revalidatePath(`/courses/${courseId}/groups`);
}

export async function removeGroupMemberAction(formData: FormData) {
  await requireRole("TEACHER");
  const courseId = String(formData.get("courseId"));
  const groupId = String(formData.get("groupId"));
  const userId = String(formData.get("userId"));

  await removeGroupMember(prisma, groupId, userId);
  revalidatePath(`/courses/${courseId}/groups`);
}
