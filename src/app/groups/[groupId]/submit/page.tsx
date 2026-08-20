import { redirect } from "next/navigation";
import { AuthorizationError, requireGroupMembership } from "@/lib/authorization";
import { getLatestCycleForGroup } from "@/lib/review-screen";
import { prisma } from "@/lib/prisma";
import { UploadForm } from "./upload-form";

export default async function SubmitPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;

  try {
    await requireGroupMembership(groupId);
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
        <p>Non c&apos;è ancora un ciclo di consegna attivo per questo gruppo.</p>
      </main>
    );
  }

  const submission = await prisma.submission.findUnique({
    where: { cycleId: cycle.id },
    select: { fileType: true, submittedAt: true },
  });

  return (
    <main>
      <h1>Carica la tua consegna</h1>
      <UploadForm
        cycleId={cycle.id}
        existingSubmission={
          submission
            ? { fileType: submission.fileType, submittedAt: submission.submittedAt.toISOString() }
            : null
        }
      />
    </main>
  );
}
