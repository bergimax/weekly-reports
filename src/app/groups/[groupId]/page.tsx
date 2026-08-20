import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getLatestCycleForGroup, loadReviewScreenData } from "@/lib/review-screen";
import { createGcsReadUrlIssuer } from "@/lib/storage";
import { prisma } from "@/lib/prisma";
import { PdfViewer } from "@/components/pdf-viewer";
import { ReviewTabs } from "./review-tabs";

export default async function GroupReviewPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;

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

  const latestCycle = await getLatestCycleForGroup(prisma, groupId);
  if (!latestCycle) {
    return (
      <main>
        <h1>Nessun ciclo di feedback</h1>
        <p>Questo gruppo non ha ancora un ciclo di feedback creato.</p>
      </main>
    );
  }

  const data = await loadReviewScreenData(prisma, latestCycle.id);
  if (!data) {
    return (
      <main>
        <h1>Ciclo non trovato</h1>
      </main>
    );
  }

  let pdfUrl: string | null = null;
  let pdfError: string | null = null;
  if (data.pdfObjectPath) {
    try {
      const { url } = await createGcsReadUrlIssuer().getReadUrl(data.pdfObjectPath);
      pdfUrl = url;
    } catch (err) {
      pdfError = err instanceof Error ? err.message : String(err);
    }
  }

  return (
    <main style={{ display: "flex", gap: "1rem" }}>
      <section style={{ flex: 1 }}>
        <h1>
          {data.groupName} — {data.weekLabel}
        </h1>
        {pdfUrl && <PdfViewer url={pdfUrl} />}
        {!pdfUrl && pdfError && <p>Impossibile generare il link al file: {pdfError}</p>}
        {!pdfUrl && !pdfError && <p>Nessuna consegna disponibile per questo ciclo.</p>}
      </section>
      <section style={{ flex: 1 }}>
        <ReviewTabs data={data} />
      </section>
    </main>
  );
}
