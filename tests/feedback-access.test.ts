import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  buildFeedbackAccessFilter,
  findAccessibleFeedback,
  findAccessibleFeedbackById,
  findAccessibleMessages,
} from "@/lib/feedback-access";

/**
 * Fake Prisma client with just enough real filtering logic (against a small
 * fixture) to prove the access filter, once applied, actually excludes rows
 * -- not just that the right `where` object was constructed.
 */
function fakeDb(opts: {
  memberships?: Array<{ groupId: string }>;
  feedbacks?: Array<{ id: string; targetUserId: string | null; groupId: string }>;
  messagesByFeedback?: Record<string, Array<{ id: string; body: string }>>;
}) {
  const feedbacks = opts.feedbacks ?? [];
  const memberships = opts.memberships ?? [];
  const messagesByFeedback = opts.messagesByFeedback ?? {};

  function matchesFilter(f: (typeof feedbacks)[number], filter: any): boolean {
    if (filter.OR) return filter.OR.some((clause: any) => matchesFilter(f, clause));
    if (filter.AND) return filter.AND.every((clause: any) => matchesFilter(f, clause));
    if ("targetUserId" in filter && f.targetUserId !== filter.targetUserId) return false;
    if (filter.cycle?.groupId?.in && !filter.cycle.groupId.in.includes(f.groupId)) return false;
    if ("id" in filter && f.id !== filter.id) return false;
    return true;
  }

  return {
    groupMember: {
      findMany: vi.fn(async () => memberships),
    },
    feedback: {
      findMany: vi.fn(async ({ where }: any) => feedbacks.filter((f) => matchesFilter(f, where))),
      findFirst: vi.fn(async ({ where }: any) => feedbacks.find((f) => matchesFilter(f, where)) ?? null),
    },
    message: {
      findMany: vi.fn(async ({ where }: any) => messagesByFeedback[where.feedbackId] ?? []),
    },
  } as unknown as PrismaClient;
}

describe("buildFeedbackAccessFilter", () => {
  it("gives a TEACHER an unrestricted filter", async () => {
    const db = fakeDb({});
    const filter = await buildFeedbackAccessFilter(db, { id: "t1", role: "TEACHER" });
    expect(filter).toEqual({});
  });

  it("scopes a STUDENT to their own groups' group feedback and their own individual feedback", async () => {
    const db = fakeDb({ memberships: [{ groupId: "g1" }] });
    const filter = await buildFeedbackAccessFilter(db, { id: "u1", role: "STUDENT" });
    expect(filter).toEqual({
      OR: [
        { targetUserId: null, cycle: { groupId: { in: ["g1"] } } },
        { targetUserId: "u1" },
      ],
    });
  });
});

describe("findAccessibleFeedback / findAccessibleFeedbackById", () => {
  const fixture = {
    memberships: [{ groupId: "g1" }],
    feedbacks: [
      { id: "f-group", targetUserId: null, groupId: "g1" },
      { id: "f-mine", targetUserId: "u1", groupId: "g1" },
      { id: "f-other-member", targetUserId: "u2", groupId: "g1" },
      { id: "f-other-group", targetUserId: null, groupId: "g2" },
    ],
  };

  it("a student sees their group's group feedback and their own individual feedback", async () => {
    const db = fakeDb(fixture);
    const results = await findAccessibleFeedback(db, { id: "u1", role: "STUDENT" });
    expect(results.map((f: any) => f.id).sort()).toEqual(["f-group", "f-mine"]);
  });

  it("EXPLICIT TEST: a student cannot fetch another member's individual feedback by id -- returns nothing", async () => {
    const db = fakeDb(fixture);
    const result = await findAccessibleFeedbackById(db, { id: "u1", role: "STUDENT" }, "f-other-member");
    expect(result).toBeNull();
  });

  it("a student cannot see group feedback from a group they don't belong to", async () => {
    const db = fakeDb(fixture);
    const result = await findAccessibleFeedbackById(db, { id: "u1", role: "STUDENT" }, "f-other-group");
    expect(result).toBeNull();
  });

  it("a TEACHER can fetch any feedback by id", async () => {
    const db = fakeDb(fixture);
    const result = await findAccessibleFeedbackById(db, { id: "t1", role: "TEACHER" }, "f-other-member");
    expect(result).not.toBeNull();
  });
});

describe("findAccessibleMessages", () => {
  const fixture = {
    memberships: [{ groupId: "g1" }],
    feedbacks: [
      { id: "f-mine", targetUserId: "u1", groupId: "g1" },
      { id: "f-other-member", targetUserId: "u2", groupId: "g1" },
    ],
    messagesByFeedback: {
      "f-mine": [{ id: "m1", body: "About my feedback" }],
      "f-other-member": [{ id: "m2", body: "Private to the other student" }],
    },
  };

  it("returns messages for the student's own individual feedback", async () => {
    const db = fakeDb(fixture);
    const messages = await findAccessibleMessages(db, { id: "u1", role: "STUDENT" }, "f-mine");
    expect(messages).toEqual([{ id: "m1", body: "About my feedback" }]);
  });

  it("EXPLICIT TEST: blocks indirect access to another member's individual-feedback thread via Message", async () => {
    const db = fakeDb(fixture);
    const messages = await findAccessibleMessages(db, { id: "u1", role: "STUDENT" }, "f-other-member");
    expect(messages).toEqual([]);
  });
});
