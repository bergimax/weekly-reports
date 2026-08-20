import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { getTeacherInboxThreads, groupThreadsByGroup } from "@/lib/teacher-inbox";

function fakeDb(feedbacks: any[]) {
  return {
    feedback: { findMany: vi.fn(async () => feedbacks) },
  } as unknown as PrismaClient;
}

function feedbackRow(opts: {
  id: string;
  groupId: string;
  groupName: string;
  targetUserId?: string | null;
  targetUserName?: string | null;
  lastMessage?: { authorId: string; authorName: string; body: string; createdAt: string } | null;
  messageCount?: number;
}) {
  return {
    id: opts.id,
    targetUserId: opts.targetUserId ?? null,
    targetUser: opts.targetUserName ? { name: opts.targetUserName } : null,
    cycle: { group: { id: opts.groupId, name: opts.groupName } },
    thread: opts.lastMessage
      ? [
          {
            body: opts.lastMessage.body,
            authorId: opts.lastMessage.authorId,
            createdAt: new Date(opts.lastMessage.createdAt),
            author: { name: opts.lastMessage.authorName },
          },
        ]
      : [],
    _count: { thread: opts.messageCount ?? (opts.lastMessage ? 1 : 0) },
  };
}

describe("getTeacherInboxThreads", () => {
  it("marks a thread as needing attention when the last message isn't from the teacher", async () => {
    const db = fakeDb([
      feedbackRow({
        id: "f1",
        groupId: "g1",
        groupName: "Group 1",
        lastMessage: { authorId: "student-1", authorName: "Alice", body: "Any feedback?", createdAt: "2026-08-20T10:00:00Z" },
      }),
    ]);

    const [thread] = await getTeacherInboxThreads(db, "teacher-1");
    expect(thread.needsAttention).toBe(true);
  });

  it("does not need attention when the teacher posted the last message", async () => {
    const db = fakeDb([
      feedbackRow({
        id: "f1",
        groupId: "g1",
        groupName: "Group 1",
        lastMessage: { authorId: "teacher-1", authorName: "Prof", body: "Sure, here's more detail", createdAt: "2026-08-20T10:00:00Z" },
      }),
    ]);

    const [thread] = await getTeacherInboxThreads(db, "teacher-1");
    expect(thread.needsAttention).toBe(false);
  });

  it("sorts threads needing attention first, then by most recent activity", async () => {
    const db = fakeDb([
      feedbackRow({
        id: "old-needs-attention",
        groupId: "g1",
        groupName: "Group 1",
        lastMessage: { authorId: "student-1", authorName: "Alice", body: "?", createdAt: "2026-08-18T10:00:00Z" },
      }),
      feedbackRow({
        id: "resolved-recent",
        groupId: "g1",
        groupName: "Group 1",
        lastMessage: { authorId: "teacher-1", authorName: "Prof", body: "ok", createdAt: "2026-08-20T10:00:00Z" },
      }),
      feedbackRow({
        id: "new-needs-attention",
        groupId: "g2",
        groupName: "Group 2",
        lastMessage: { authorId: "student-2", authorName: "Bob", body: "?", createdAt: "2026-08-19T10:00:00Z" },
      }),
    ]);

    const threads = await getTeacherInboxThreads(db, "teacher-1");
    expect(threads.map((t) => t.feedbackId)).toEqual([
      "new-needs-attention",
      "old-needs-attention",
      "resolved-recent",
    ]);
  });

  it("scopes the query to feedback given by the teacher, with at least one message", async () => {
    const db = fakeDb([]);
    await getTeacherInboxThreads(db, "teacher-1");
    expect(db.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { teacherId: "teacher-1", thread: { some: {} } },
      }),
    );
  });
});

describe("groupThreadsByGroup", () => {
  it("groups threads by their groupId, preserving order within a group", async () => {
    const db = fakeDb([
      feedbackRow({ id: "f1", groupId: "g1", groupName: "Group 1", lastMessage: { authorId: "s1", authorName: "A", body: "x", createdAt: "2026-08-20T10:00:00Z" } }),
      feedbackRow({ id: "f2", groupId: "g2", groupName: "Group 2", lastMessage: { authorId: "s2", authorName: "B", body: "y", createdAt: "2026-08-19T10:00:00Z" } }),
      feedbackRow({ id: "f3", groupId: "g1", groupName: "Group 1", targetUserId: "s1", targetUserName: "Alice", lastMessage: { authorId: "s1", authorName: "Alice", body: "z", createdAt: "2026-08-18T10:00:00Z" } }),
    ]);

    const threads = await getTeacherInboxThreads(db, "teacher-1");
    const groups = groupThreadsByGroup(threads);

    expect(groups.map((g) => g.groupId)).toEqual(["g1", "g2"]);
    expect(groups[0].threads.map((t) => t.feedbackId)).toEqual(["f1", "f3"]);
  });
});
