import { describe, expect, it, vi } from "vitest";
import type { Session } from "next-auth";
import type { PrismaClient } from "@prisma/client";
import { AuthorizationError, requireGroupMembership, requireRole } from "@/lib/authorization";

function sessionWith(user: { id: string; role: "TEACHER" | "STUDENT" } | null): () => Promise<Session | null> {
  if (!user) return async () => null;
  return async () => ({
    user: { id: user.id, role: user.role },
    expires: "2099-01-01T00:00:00.000Z",
  });
}

function fakePrismaWithMembership(members: Array<{ groupId: string; userId: string }>) {
  return {
    groupMember: {
      findUnique: vi.fn(async ({ where: { groupId_userId } }: { where: { groupId_userId: { groupId: string; userId: string } } }) => {
        const { groupId, userId } = groupId_userId;
        const found = members.find((m) => m.groupId === groupId && m.userId === userId);
        return found ?? null;
      }),
    },
  } as unknown as PrismaClient;
}

describe("requireRole", () => {
  it("throws 401 when there is no session", async () => {
    await expect(requireRole("TEACHER", { getSession: sessionWith(null) })).rejects.toMatchObject({
      status: 401,
    });
  });

  it("throws 403 when the session has a different role", async () => {
    const getSession = sessionWith({ id: "u1", role: "STUDENT" });
    await expect(requireRole("TEACHER", { getSession })).rejects.toMatchObject({ status: 403 });
  });

  it("resolves with the session when the role matches", async () => {
    const getSession = sessionWith({ id: "u1", role: "TEACHER" });
    const session = await requireRole("TEACHER", { getSession });
    expect(session.user?.id).toBe("u1");
  });

  it("throws instances of AuthorizationError", async () => {
    await expect(requireRole("TEACHER", { getSession: sessionWith(null) })).rejects.toBeInstanceOf(
      AuthorizationError,
    );
  });
});

describe("requireGroupMembership", () => {
  it("throws 401 when there is no session", async () => {
    const client = fakePrismaWithMembership([]);
    await expect(
      requireGroupMembership("g1", { getSession: sessionWith(null), client }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("throws 403 when a student is not a member of the group", async () => {
    const client = fakePrismaWithMembership([{ groupId: "g1", userId: "other" }]);
    const getSession = sessionWith({ id: "u1", role: "STUDENT" });
    await expect(requireGroupMembership("g1", { getSession, client })).rejects.toMatchObject({
      status: 403,
    });
  });

  it("resolves when a student is a member of the group", async () => {
    const client = fakePrismaWithMembership([{ groupId: "g1", userId: "u1" }]);
    const getSession = sessionWith({ id: "u1", role: "STUDENT" });
    const session = await requireGroupMembership("g1", { getSession, client });
    expect(session.user?.id).toBe("u1");
  });

  it("lets a TEACHER bypass the membership check entirely", async () => {
    const client = fakePrismaWithMembership([]); // no membership rows at all
    const getSession = sessionWith({ id: "teacher-1", role: "TEACHER" });
    const session = await requireGroupMembership("g1", { getSession, client });
    expect(session.user?.id).toBe("teacher-1");
    expect(client.groupMember.findUnique).not.toHaveBeenCalled();
  });
});

describe("composability", () => {
  it("requireRole then requireGroupMembership can be chained in sequence", async () => {
    const client = fakePrismaWithMembership([{ groupId: "g1", userId: "u1" }]);
    const getSession = sessionWith({ id: "u1", role: "STUDENT" });

    await requireRole("STUDENT", { getSession });
    const session = await requireGroupMembership("g1", { getSession, client });
    expect(session.user?.id).toBe("u1");
  });

  it("a chained call surfaces the first failure (wrong role) before reaching membership", async () => {
    const getSession = sessionWith({ id: "u1", role: "STUDENT" });
    await expect(requireRole("TEACHER", { getSession })).rejects.toMatchObject({ status: 403 });
  });
});
