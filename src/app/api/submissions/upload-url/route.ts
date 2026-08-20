import { NextResponse, type NextRequest } from "next/server";
import { AuthorizationError, requireGroupMembership } from "@/lib/authorization";
import { CycleNotFoundError, InvalidFileTypeError, getCycleGroupId, issueSubmissionUploadUrl } from "@/lib/submissions";
import { createGcsUploadUrlIssuer } from "@/lib/storage";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const cycleId = body?.cycleId;
  if (typeof cycleId !== "string") {
    return NextResponse.json({ error: "cycleId is required." }, { status: 400 });
  }

  try {
    const groupId = await getCycleGroupId(prisma, cycleId);
    await requireGroupMembership(groupId);

    const result = await issueSubmissionUploadUrl(createGcsUploadUrlIssuer(), cycleId, body?.fileType);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof CycleNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof InvalidFileTypeError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
