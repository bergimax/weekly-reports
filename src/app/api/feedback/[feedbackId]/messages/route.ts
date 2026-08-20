import { NextResponse, type NextRequest } from "next/server";
import { AuthorizationError, requireGroupMembership } from "@/lib/authorization";
import { canAccessFeedback, getFeedbackAccessInfo } from "@/lib/student-feedback";
import { findAccessibleMessages } from "@/lib/feedback-access";
import { prisma } from "@/lib/prisma";

async function authorize(feedbackId: string) {
  const access = await getFeedbackAccessInfo(prisma, feedbackId);
  if (!access) {
    return { error: NextResponse.json({ error: "Feedback not found." }, { status: 404 }) };
  }

  const session = await requireGroupMembership(access.groupId);

  if (
    !canAccessFeedback(
      { role: session.user!.role!, userId: session.user!.id! },
      { targetUserId: access.targetUserId },
    )
  ) {
    return {
      error: NextResponse.json({ error: "Not authorized for this feedback." }, { status: 403 }),
    };
  }

  return { session };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ feedbackId: string }> },
) {
  const { feedbackId } = await params;
  try {
    const result = await authorize(feedbackId);
    if (result.error) return result.error;

    // #16's data-layer filter, not just this route's own check above: even
    // if the entry-point gate had a bug, this independently refuses to
    // return another member's individual-feedback messages.
    const messages = await findAccessibleMessages(
      prisma,
      { id: result.session!.user!.id!, role: result.session!.user!.role! },
      feedbackId,
    );
    return NextResponse.json({ messages });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ feedbackId: string }> },
) {
  const { feedbackId } = await params;
  try {
    const result = await authorize(feedbackId);
    if (result.error) return result.error;

    const body = await req.json().catch(() => null);
    const text = typeof body?.body === "string" ? body.body.trim() : "";
    if (!text) {
      return NextResponse.json({ error: "body is required." }, { status: 400 });
    }

    const message = await prisma.message.create({
      data: { feedbackId, authorId: result.session!.user!.id!, body: text },
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: { select: { id: true, name: true } },
      },
    });
    return NextResponse.json({ message });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
