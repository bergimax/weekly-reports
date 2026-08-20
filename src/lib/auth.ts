import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import type { PrismaClient, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type SessionUserRecord = { id: string; role: Role };

export async function resolveSessionUser(
  client: PrismaClient,
  email: string,
): Promise<SessionUserRecord | null> {
  const user = await client.user.findUnique({ where: { email } });
  return user ? { id: user.id, role: user.role } : null;
}

/**
 * Bootstrap for the very first user in the whole system: since importing
 * teachers (#20) itself requires an already-logged-in TEACHER to trigger a
 * Classroom sync, something has to create the first one. Chosen behavior
 * (per explicit decision on #20): auto-create as TEACHER, but ONLY when the
 * User table is completely empty -- every login after that first one goes
 * through the normal resolveSessionUser path and is rejected if unknown,
 * same as before. This intentionally does not use a transaction/lock: two
 * truly simultaneous first-ever logins could each pass the count()===0
 * check and both get auto-created as TEACHER. Accepted as a low-probability
 * edge case specific to the one-time bootstrap moment, not a general
 * sign-up path.
 */
export async function resolveOrBootstrapFirstTeacher(
  client: PrismaClient,
  profile: { googleId: string; email: string; name: string },
): Promise<SessionUserRecord | null> {
  const existing = await resolveSessionUser(client, profile.email);
  if (existing) return existing;

  const userCount = await client.user.count();
  if (userCount > 0) return null;

  const created = await client.user.create({
    data: {
      googleId: profile.googleId,
      email: profile.email,
      name: profile.name,
      role: "TEACHER",
    },
  });
  return { id: created.id, role: created.role };
}

export function buildAuthOptions(client: PrismaClient): NextAuthOptions {
  return {
    providers: [
      GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        authorization: {
          params: {
            scope:
              "openid email profile " +
              "https://www.googleapis.com/auth/classroom.courses.readonly " +
              "https://www.googleapis.com/auth/classroom.rosters.readonly " +
              // classroom.rosters.readonly alone does NOT populate
              // UserProfile.emailAddress on roster entries -- confirmed via
              // Google's docs while working on #20. Without this, every
              // imported student/teacher in classroom-sync.ts has no email
              // and is silently skipped (a real bug in #5's original import,
              // fixed here).
              "https://www.googleapis.com/auth/classroom.profile.emails " +
              // #24: lets the app post announcements to notify students of
              // new feedback via Classroom's native feed.
              "https://www.googleapis.com/auth/classroom.announcements",
          },
        },
      }),
    ],
    session: {
      strategy: "jwt",
    },
    pages: {
      error: "/auth/error",
    },
    callbacks: {
      async signIn({ user }) {
        if (!user.email || !user.id) return false;
        const record = await resolveOrBootstrapFirstTeacher(client, {
          googleId: user.id,
          email: user.email,
          name: user.name ?? user.email,
        });
        return record !== null;
      },
      async jwt({ token, user, account }) {
        if (user?.email && user.id) {
          const record = await resolveOrBootstrapFirstTeacher(client, {
            googleId: user.id,
            email: user.email,
            name: user.name ?? user.email,
          });
          token.userId = record?.id ?? null;
          token.role = record?.role ?? null;
        }
        // Only present on the initial sign-in redirect from Google; needed
        // server-side (via next-auth/jwt getToken) to call the Classroom API.
        // No refresh-token handling: the access token expires after ~1h and
        // a fresh sign-in is required after that (acceptable for the MVP
        // sync job, which is a manually triggered, low-frequency action).
        if (account?.access_token) {
          token.accessToken = account.access_token;
        }
        return token;
      },
      async session({ session, token }) {
        if (session.user) {
          session.user.id = (token.userId as string | null) ?? null;
          session.user.role = (token.role as Role | null) ?? null;
        }
        return session;
      },
    },
  };
}

export const authOptions: NextAuthOptions = buildAuthOptions(prisma);
