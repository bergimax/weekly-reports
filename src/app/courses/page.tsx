import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getTeacherCourses } from "@/lib/group-management";
import { prisma } from "@/lib/prisma";

export default async function CoursesPage() {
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

  const courses = await getTeacherCourses(prisma, session.user!.id!);

  return (
    <main>
      <h1>I miei corsi</h1>
      {courses.length === 0 && <p>Nessun corso trovato. Prova prima a sincronizzare Classroom.</p>}
      <ul>
        {courses.map((course) => (
          <li key={course.id}>
            <Link href={`/courses/${course.id}/groups`}>{course.name}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
