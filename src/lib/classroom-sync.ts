import type { PrismaClient } from "@prisma/client";
import type { ClassroomClient } from "@/lib/classroom-client";

export type SyncError = {
  courseId?: string;
  courseName?: string;
  message: string;
};

export type SyncResult = {
  coursesSynced: number;
  studentsSynced: number;
  errors: SyncError[];
};

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Syncs Course and (student) User rows from Google Classroom.
 *
 * Does NOT create Group/GroupMember rows: Classroom has no concept of a
 * sub-course "group", and the issue that specifies this job (backlog #5)
 * flags that where Group rows come from is still an open product question
 * (manual creation in-app after import? some other source?) that needs to
 * be resolved before that part can be implemented. See the issue comment.
 */
export async function syncClassroom(client: ClassroomClient, db: PrismaClient): Promise<SyncResult> {
  const result: SyncResult = { coursesSynced: 0, studentsSynced: 0, errors: [] };

  let courses;
  try {
    courses = await client.listCourses();
  } catch (err) {
    result.errors.push({ message: `Failed to list courses: ${errorMessage(err)}` });
    return result;
  }

  for (const course of courses) {
    try {
      await db.course.upsert({
        where: { classroomCourseId: course.id },
        create: { classroomCourseId: course.id, name: course.name },
        update: { name: course.name },
      });
      result.coursesSynced += 1;

      const students = await client.listStudents(course.id);
      for (const student of students) {
        const email = student.profile.emailAddress;
        if (!email) continue; // User.email is required/unique; skip unusable records

        await db.user.upsert({
          where: { googleId: student.profile.id },
          create: {
            googleId: student.profile.id,
            email,
            name: student.profile.name?.fullName ?? email,
            role: "STUDENT",
          },
          update: {
            email,
            name: student.profile.name?.fullName ?? email,
          },
        });
        result.studentsSynced += 1;
      }
    } catch (err) {
      result.errors.push({
        courseId: course.id,
        courseName: course.name,
        message: errorMessage(err),
      });
    }
  }

  return result;
}
