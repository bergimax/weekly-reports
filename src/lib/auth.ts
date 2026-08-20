import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import type { PrismaClient, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function resolveUserRole(
  client: PrismaClient,
  email: string,
): Promise<Role | null> {
  const user = await client.user.findUnique({ where: { email } });
  return user?.role ?? null;
}

export function buildAuthOptions(client: PrismaClient): NextAuthOptions {
  return {
    providers: [
      GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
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
        const role = await resolveUserRole(client, user.email);
        return role !== null;
      },
      async jwt({ token, user }) {
        if (user?.email) {
          token.role = await resolveUserRole(client, user.email);
        }
        return token;
      },
      async session({ session, token }) {
        if (session.user) {
          session.user.role = (token.role as Role | null) ?? null;
        }
        return session;
      },
    },
  };
}

export const authOptions: NextAuthOptions = buildAuthOptions(prisma);
