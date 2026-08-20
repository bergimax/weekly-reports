import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { ClassroomClient } from "@/lib/classroom-client";
import { notifyGroupFeedback, notifyIndividualFeedback } from "@/lib/classroom-notifications";

function fakeDb(opts: {
  cycle?: { weekLabel: string; courseId: string };
  groupMembers?: string[]; // googleIds
  targetUserGoogleId?: string;
}) {
  return {
    feedbackCycle: {
      findUnique: vi.fn(async () =>
        opts.cycle ? { weekLabel: opts.cycle.weekLabel, group: { courseId: opts.cycle.courseId } } : null,
      ),
    },
    groupMember: {
      findMany: vi.fn(async () => (opts.groupMembers ?? []).map((googleId) => ({ user: { googleId } }))),
    },
    user: {
      findUnique: vi.fn(async () =>
        opts.targetUserGoogleId ? { googleId: opts.targetUserGoogleId } : null,
      ),
    },
  } as unknown as PrismaClient;
}

describe("notifyGroupFeedback", () => {
  it("skips (does not throw) when there is no Classroom client available", async () => {
    const db = fakeDb({});
    const outcome = await notifyGroupFeedback(db, null, "cycle-1", "group-1");
    expect(outcome.status).toBe("skipped");
  });

  it("posts an announcement scoped to the group's members via individualStudentsOptions", async () => {
    const db = fakeDb({
      cycle: { weekLabel: "Week 1", courseId: "course-1" },
      groupMembers: ["g-alice", "g-bob"],
    });
    const createAnnouncement = vi.fn(async () => {});
    const client = { createAnnouncement } as unknown as ClassroomClient;

    const outcome = await notifyGroupFeedback(db, client, "cycle-1", "group-1");

    expect(outcome).toEqual({ status: "sent" });
    expect(createAnnouncement).toHaveBeenCalledWith(
      "course-1",
      expect.stringContaining("Week 1"),
      ["g-alice", "g-bob"],
    );
  });

  it("skips when the group has no members to notify", async () => {
    const db = fakeDb({ cycle: { weekLabel: "Week 1", courseId: "course-1" }, groupMembers: [] });
    const client = { createAnnouncement: vi.fn() } as unknown as ClassroomClient;

    const outcome = await notifyGroupFeedback(db, client, "cycle-1", "group-1");

    expect(outcome.status).toBe("skipped");
    expect(client.createAnnouncement).not.toHaveBeenCalled();
  });

  it("reports a failed outcome instead of throwing when the Classroom API call errors", async () => {
    const db = fakeDb({ cycle: { weekLabel: "Week 1", courseId: "course-1" }, groupMembers: ["g-alice"] });
    const client = {
      createAnnouncement: vi.fn(async () => {
        throw new Error("Classroom API 500");
      }),
    } as unknown as ClassroomClient;

    const outcome = await notifyGroupFeedback(db, client, "cycle-1", "group-1");

    expect(outcome).toEqual({ status: "failed", error: expect.stringContaining("500") });
  });
});

describe("notifyIndividualFeedback", () => {
  it("posts an announcement scoped to just the target student", async () => {
    const db = fakeDb({ cycle: { weekLabel: "Week 1", courseId: "course-1" }, targetUserGoogleId: "g-alice" });
    const createAnnouncement = vi.fn(async () => {});
    const client = { createAnnouncement } as unknown as ClassroomClient;

    const outcome = await notifyIndividualFeedback(db, client, "cycle-1", "user-alice");

    expect(outcome).toEqual({ status: "sent" });
    expect(createAnnouncement).toHaveBeenCalledWith("course-1", expect.any(String), ["g-alice"]);
  });

  it("skips when there is no Classroom client available", async () => {
    const db = fakeDb({});
    const outcome = await notifyIndividualFeedback(db, null, "cycle-1", "user-alice");
    expect(outcome.status).toBe("skipped");
  });
});
