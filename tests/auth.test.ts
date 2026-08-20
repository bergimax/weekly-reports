import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { buildAuthOptions, resolveUserRole } from "@/lib/auth";

function fakePrisma(usersByEmail: Record<string, { role: "TEACHER" | "STUDENT" }>) {
  return {
    user: {
      findUnique: vi.fn(async ({ where: { email } }: { where: { email: string } }) => {
        return usersByEmail[email] ?? null;
      }),
    },
  } as unknown as PrismaClient;
}

describe("resolveUserRole", () => {
  it("returns the role for a known user", async () => {
    const client = fakePrisma({ "teacher@example.com": { role: "TEACHER" } });
    await expect(resolveUserRole(client, "teacher@example.com")).resolves.toBe("TEACHER");
  });

  it("returns null for an email with no matching User", async () => {
    const client = fakePrisma({});
    await expect(resolveUserRole(client, "nobody@example.com")).resolves.toBeNull();
  });
});

describe("authOptions.callbacks.signIn", () => {
  const client = fakePrisma({ "teacher@example.com": { role: "TEACHER" } });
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
  it("keeps the role on the token after the initial sign-in, without a user object on later calls", async () => {
    const client = fakePrisma({ "teacher@example.com": { role: "TEACHER" } });
    const { jwt, session } = buildAuthOptions(client).callbacks!;

    // Role lookup happens against the real DB via resolveUserRole in the
    // actual callback; here we only exercise the persistence contract:
    // once `token.role` is set, subsequent refreshes (no `user` argument,
    // as Auth.js does on every request after the first) must not drop it.
    let token = { role: "TEACHER" };

    // Simulate a page refresh: jwt callback runs again without `user`.
    // @ts-expect-error - partial args for the test
    token = await jwt({ token });
    expect(token.role).toBe("TEACHER");

    // @ts-expect-error - partial args for the test
    const result = (await session({ session: { user: {} }, token })) as import("next-auth").Session;
    expect(result.user?.role).toBe("TEACHER");
  });
});
