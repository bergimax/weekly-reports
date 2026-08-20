import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { FeedbackThread } from "@/components/feedback-thread";

export default async function FeedbackDetailPage({
  params,
}: {
  params: Promise<{ feedbackId: string }>;
}) {
  const { feedbackId } = await params;

  try {
    await requireRole("TEACHER");
  } catch (err) {
    if (!(err instanceof AuthorizationError)) throw err;
    if (err.status === 401) redirect("/api/auth/signin");
    return (
      <main>
        <h1>Accesso non autorizzato</h1>
        <p>Questa pagina è riservata ai professori.</p>
      </main>
    );
  }

  const feedback = await prisma.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      score: true,
      comment: true,
      targetUser: { select: { name: true } },
      cycle: { select: { weekLabel: true, group: { select: { name: true } } } },
    },
  });

  if (!feedback) {
    return (
      <main>
        <h1>Conversazione non trovata</h1>
      </main>
    );
  }

  return (
    <main>
      <h1>
        {feedback.cycle.group.name} — {feedback.cycle.weekLabel}
        {feedback.targetUser ? ` — ${feedback.targetUser.name}` : " — Feedback di gruppo"}
      </h1>
      <p>Punteggio: {feedback.score}</p>
      <p>{feedback.comment}</p>
      <FeedbackThread feedbackId={feedbackId} />
    </main>
  );
}
