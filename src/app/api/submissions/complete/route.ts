import { NextResponse, type NextRequest } from "next/server";
import { AuthorizationError, requireGroupMembership } from "@/lib/authorization";
import {
  CycleNotFoundError,
  InvalidFileTypeError,
  ObjectPathMismatchError,
  completeSubmission,
  getCycleGroupId,
} from "@/lib/submissions";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const cycleId = body?.cycleId;
  const objectPath = body?.objectPath;
  if (typeof cycleId !== "string" || typeof objectPath !== "string") {
    return NextResponse.json({ error: "cycleId and objectPath are required." }, { status: 400 });
  }

  try {
    const groupId = await getCycleGroupId(prisma, cycleId);
    await requireGroupMembership(groupId);

    const submission = await completeSubmission(prisma, cycleId, body?.fileType, objectPath);
    return NextResponse.json(submission);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof CycleNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof InvalidFileTypeError || err instanceof ObjectPathMismatchError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
