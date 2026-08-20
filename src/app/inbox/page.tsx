import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getTeacherInboxThreads, groupThreadsByGroup } from "@/lib/teacher-inbox";
import { prisma } from "@/lib/prisma";

export default async function TeacherInboxPage() {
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

  const threads = await getTeacherInboxThreads(prisma, session.user!.id!);
  const groups = groupThreadsByGroup(threads);

  return (
    <main>
      <h1>Posta in arrivo</h1>
      {groups.length === 0 && <p>Nessuna conversazione al momento.</p>}
      {groups.map((group) => (
        <section key={group.groupId}>
          <h2>{group.groupName}</h2>
          <ul>
            {group.threads.map((thread) => (
              <li key={thread.feedbackId}>
                <Link href={`/feedback/${thread.feedbackId}`}>
                  {thread.needsAttention && <strong>[Richiede risposta] </strong>}
                  {thread.targetUserName ?? "Feedback di gruppo"}
                  {thread.lastMessage && <> — &quot;{thread.lastMessage.body}&quot;</>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
