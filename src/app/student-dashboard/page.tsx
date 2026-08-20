import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getStudentDashboardData } from "@/lib/student-dashboard";
import { prisma } from "@/lib/prisma";
import { GradeTrendChart } from "@/components/grade-trend-chart";

export default async function StudentDashboardPage() {
  let session;
  try {
    session = await requireRole("STUDENT");
  } catch (err) {
    if (!(err instanceof AuthorizationError)) throw err;
    if (err.status === 401) redirect("/api/auth/signin");
    return (
      <main>
        <h1>Accesso non autorizzato</h1>
        <p>Questa pagina è riservata agli studenti.</p>
      </main>
    );
  }

  const { trend, projectedFinalGrade } = await getStudentDashboardData(prisma, session.user!.id!);

  return (
    <main>
      <h1>Il mio andamento</h1>

      <section>
        <h2>Proiezione del voto finale</h2>
        <p>
          {projectedFinalGrade !== null
            ? `Media attuale: ${projectedFinalGrade.toFixed(1)}`
            : "Nessun ciclo valutato ancora."}
        </p>
      </section>

      <section>
        <h2>Andamento dei voti</h2>
        {trend.length > 0 ? (
          <GradeTrendChart trend={trend} />
        ) : (
          <p>Nessun dato disponibile ancora.</p>
        )}
      </section>
    </main>
  );
}
