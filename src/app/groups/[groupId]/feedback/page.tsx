import { redirect } from "next/navigation";
import { AuthorizationError, requireGroupMembership } from "@/lib/authorization";
import { getLatestCycleForGroup } from "@/lib/review-screen";
import { loadStudentFeedbackView } from "@/lib/student-feedback";
import { prisma } from "@/lib/prisma";
import { FeedbackThread } from "@/components/feedback-thread";

export default async function StudentFeedbackPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;

  let session;
  try {
    session = await requireGroupMembership(groupId);
  } catch (err) {
    if (!(err instanceof AuthorizationError)) throw err;
    if (err.status === 401) redirect("/api/auth/signin");
    return (
      <main>
        <h1>Accesso non autorizzato</h1>
        <p>Non fai parte di questo gruppo.</p>
      </main>
    );
  }

  const cycle = await getLatestCycleForGroup(prisma, groupId);
  if (!cycle) {
    return (
      <main>
        <h1>Nessun ciclo attivo</h1>
        <p>Non c&apos;è ancora un ciclo di feedback per questo gruppo.</p>
      </main>
    );
  }

  const view = await loadStudentFeedbackView(prisma, cycle.id, session.user!.id!);

  if (!view.groupFeedback && !view.individualFeedback) {
    return (
      <main>
        <h1>Il tuo feedback</h1>
        <p>In attesa di valutazione per questo ciclo.</p>
      </main>
    );
  }

  return (
    <main>
      <h1>Il tuo feedback</h1>
      {view.groupFeedback && (
        <section>
          <h2>Feedback di gruppo</h2>
          <p>Punteggio: {view.groupFeedback.score}</p>
          <p>{view.groupFeedback.comment}</p>
          <FeedbackThread feedbackId={view.groupFeedback.feedbackId} />
        </section>
      )}
      {view.individualFeedback && (
        <section>
          <h2>Il tuo feedback individuale</h2>
          <p>Punteggio: {view.individualFeedback.score}</p>
          <p>{view.individualFeedback.comment}</p>
          <FeedbackThread feedbackId={view.individualFeedback.feedbackId} />
        </section>
      )}
    </main>
  );
}
