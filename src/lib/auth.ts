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
              "https://www.googleapis.com/auth/classroom.rosters.readonly",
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
        if (!user.email) return false;
        const record = await resolveSessionUser(client, user.email);
        return record !== null;
      },
      async jwt({ token, user, account }) {
        if (user?.email) {
          const record = await resolveSessionUser(client, user.email);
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
