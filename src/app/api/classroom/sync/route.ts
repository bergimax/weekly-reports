import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { createClassroomClient } from "@/lib/classroom-client";
import { syncClassroom } from "@/lib/classroom-sync";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    await requireRole("TEACHER");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const accessToken = token?.accessToken;
  if (!accessToken) {
    return NextResponse.json(
      { error: "No Google access token on the session. Sign in again to grant Classroom access." },
      { status: 400 },
    );
  }

  const client = createClassroomClient(accessToken);
  const result = await syncClassroom(client, prisma);
  return NextResponse.json(result);
}
