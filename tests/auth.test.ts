import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { buildAuthOptions, resolveSessionUser } from "@/lib/auth";

function fakePrisma(usersByEmail: Record<string, { id: string; role: "TEACHER" | "STUDENT" }>) {
  return {
    user: {
      findUnique: vi.fn(async ({ where: { email } }: { where: { email: string } }) => {
        return usersByEmail[email] ?? null;
      }),
    },
  } as unknown as PrismaClient;
}

describe("resolveSessionUser", () => {
  it("returns the id and role for a known user", async () => {
    const client = fakePrisma({ "teacher@example.com": { id: "u1", role: "TEACHER" } });
    await expect(resolveSessionUser(client, "teacher@example.com")).resolves.toEqual({
      id: "u1",
      role: "TEACHER",
    });
  });

  it("returns null for an email with no matching User", async () => {
    const client = fakePrisma({});
    await expect(resolveSessionUser(client, "nobody@example.com")).resolves.toBeNull();
  });
});

describe("authOptions.callbacks.signIn", () => {
  const client = fakePrisma({ "teacher@example.com": { id: "u1", role: "TEACHER" } });
  const signIn = buildAuthOptions(client).callbacks!.signIn!;

  it("blocks sign-in when no User exists for the Google email (explicit rejection)", async () => {
    // @ts-expect-error - only the fields the callback reads are provided
    const result = await signIn({ user: { email: "nobody@example.com" } });
    expect(result).toBe(false);
  });

  it("blocks sign-in when the Google profile has no email", async () => {
    // @ts-expect-error - only the fields the callback reads are provided
    const result = await signIn({ user: {} });
    expect(result).toBe(false);
  });

  it("allows sign-in when a matching User exists", async () => {
    // @ts-expect-error - only the fields the callback reads are provided
    const result = await signIn({ user: { email: "teacher@example.com" } });
    expect(result).toBe(true);
  });
});

describe("authOptions.callbacks.jwt / session (persistence across refreshes)", () => {
  it("keeps id/role on the token after the initial sign-in, without a user object on later calls", async () => {
    const client = fakePrisma({ "teacher@example.com": { id: "u1", role: "TEACHER" } });
    const { jwt, session } = buildAuthOptions(client).callbacks!;

    // Role lookup happens against the real DB via resolveSessionUser in the
    // actual callback; here we only exercise the persistence contract:
    // once `token.role`/`token.userId` are set, subsequent refreshes (no
    // `user` argument, as Auth.js does on every request after the first)
    // must not drop them.
    let token = { userId: "u1", role: "TEACHER" };

    // Simulate a page refresh: jwt callback runs again without `user`.
    // @ts-expect-error - partial args for the test
    token = await jwt({ token });
    expect(token.userId).toBe("u1");
    expect(token.role).toBe("TEACHER");

    // @ts-expect-error - partial args for the test
    const result = (await session({ session: { user: {} }, token })) as import("next-auth").Session;
    expect(result.user?.id).toBe("u1");
    expect(result.user?.role).toBe("TEACHER");
  });
});
