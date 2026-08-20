import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getTeacherGroupsOverview, type GroupStatus } from "@/lib/teacher-dashboard";
import { prisma } from "@/lib/prisma";

const TRAFFIC_LIGHT: Record<GroupStatus, { label: string; color: string }> = {
  PENDING: { label: "In attesa di consegna", color: "#dc2626" },
  SUBMITTED: { label: "Consegnato, da valutare", color: "#eab308" },
  REVIEWED: { label: "Valutato", color: "#16a34a" },
  NO_CYCLE: { label: "Nessun ciclo ancora creato", color: "#9ca3af" },
};

export default async function TeacherDashboardPage() {
  let session;
  try {
    session = await requireRole("TEACHER");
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

  const groups = await getTeacherGroupsOverview(prisma, session.user!.id!);

  return (
    <main>
      <h1>I miei gruppi</h1>
      <p>
        <Link href="/courses">Gestisci corsi e gruppi</Link> · <Link href="/inbox">Posta in arrivo</Link>
      </p>
      {groups.length === 0 ? (
        <p>Nessun gruppo trovato per i tuoi corsi.</p>
      ) : (
        <ul>
          {groups.map((group) => {
            const light = TRAFFIC_LIGHT[group.status];
            return (
              <li key={group.id}>
                <Link href={`/groups/${group.id}`}>
                  <span aria-hidden="true" style={{ color: light.color }}>
                    ●
                  </span>{" "}
                  {group.name} ({group.courseName}) — {light.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
