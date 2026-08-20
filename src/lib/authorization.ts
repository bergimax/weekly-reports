import { getServerSession, type Session } from "next-auth";
import type { PrismaClient, Role } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Thrown by requireRole/requireGroupMembership on any authorization failure.
 * Callers (Route Handlers) catch this and map `status` to a Response, e.g.:
 *   try { ... } catch (e) { if (e instanceof AuthorizationError) return NextResponse.json({ error: e.message }, { status: e.status }); throw e; }
 */
export class AuthorizationError extends Error {
  status: 401 | 403;

  constructor(status: 401 | 403, message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
  }
}

type Deps = {
  getSession?: () => Promise<Session | null>;
  client?: PrismaClient;
};

async function requireSession(deps: Deps): Promise<Session> {
  const getSession = deps.getSession ?? (() => getServerSession(authOptions));
  const session = await getSession();
  if (!session?.user) {
    throw new AuthorizationError(401, "No active session.");
  }
  return session;
}

export async function requireRole(role: Role, deps: Deps = {}): Promise<Session> {
  const session = await requireSession(deps);
  if (session.user!.role !== role) {
    throw new AuthorizationError(403, `Requires role ${role}.`);
  }
  return session;
}

export async function requireGroupMembership(groupId: string, deps: Deps = {}): Promise<Session> {
  const session = await requireSession(deps);
  const client = deps.client ?? prisma;

  if (session.user!.role === "TEACHER") {
    return session;
  }

  const membership = await client.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId: session.user!.id! } },
  });

  if (!membership) {
    throw new AuthorizationError(403, "Not a member of this group.");
  }

  return session;
}
