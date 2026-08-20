import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getCourseGroupsWithMembers, getCourseRoster } from "@/lib/group-management";
import { prisma } from "@/lib/prisma";
import { addGroupMemberAction, createGroupAction, removeGroupMemberAction } from "./actions";

export default async function CourseGroupsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;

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

  const [groups, roster] = await Promise.all([
    getCourseGroupsWithMembers(prisma, courseId),
    getCourseRoster(prisma, courseId),
  ]);

  return (
    <main>
      <h1>Gruppi</h1>

      <form action={createGroupAction}>
        <input type="hidden" name="courseId" value={courseId} />
        <label>
          Nome nuovo gruppo
          <input type="text" name="name" required />
        </label>
        <button type="submit">Crea gruppo</button>
      </form>

      {groups.length === 0 && <p>Nessun gruppo ancora creato per questo corso.</p>}

      {groups.map((group) => {
        const memberIds = new Set(group.members.map((m) => m.userId));
        const availableToAdd = roster.filter((r) => !memberIds.has(r.userId));

        return (
          <section key={group.id}>
            <h2>{group.name}</h2>
            <ul>
              {group.members.map((member) => (
                <li key={member.userId}>
                  {member.name} ({member.email}){" "}
                  <form action={removeGroupMemberAction} style={{ display: "inline" }}>
                    <input type="hidden" name="courseId" value={courseId} />
                    <input type="hidden" name="groupId" value={group.id} />
                    <input type="hidden" name="userId" value={member.userId} />
                    <button type="submit">Rimuovi</button>
                  </form>
                </li>
              ))}
            </ul>

            {availableToAdd.length > 0 && (
              <form action={addGroupMemberAction}>
                <input type="hidden" name="courseId" value={courseId} />
                <input type="hidden" name="groupId" value={group.id} />
                <label>
                  Aggiungi studente
                  <select name="userId" required>
                    {availableToAdd.map((r) => (
                      <option key={r.userId} value={r.userId}>
                        {r.name} ({r.email})
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit">Aggiungi</button>
              </form>
            )}
          </section>
        );
      })}
    </main>
  );
}
