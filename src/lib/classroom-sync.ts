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
  teachersSynced: number;
  errors: SyncError[];
};

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Syncs Course, User (students and teachers), and CourseMember (student
 * roster) rows from Google Classroom.
 *
 * Does NOT create Group/GroupMember rows: Classroom has no concept of a
 * sub-course "group". #19 resolved where those come from (manual creation
 * in-app, see src/lib/group-management.ts) -- this sync only populates the
 * roster (CourseMember) that the group-management UI picks students from.
 */
export async function syncClassroom(client: ClassroomClient, db: PrismaClient): Promise<SyncResult> {
  const result: SyncResult = { coursesSynced: 0, studentsSynced: 0, teachersSynced: 0, errors: [] };

  let courses;
  try {
    courses = await client.listCourses();
  } catch (err) {
    result.errors.push({ message: `Failed to list courses: ${errorMessage(err)}` });
    return result;
  }

  for (const course of courses) {
    try {
      const dbCourse = await db.course.upsert({
        where: { classroomCourseId: course.id },
        create: { classroomCourseId: course.id, name: course.name },
        update: { name: course.name },
      });
      result.coursesSynced += 1;

      const students = await client.listStudents(course.id);
      for (const student of students) {
        const email = student.profile.emailAddress;
        if (!email) continue; // User.email is required/unique; skip unusable records

        const dbUser = await db.user.upsert({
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
        await db.courseMember.upsert({
          where: { courseId_userId: { courseId: dbCourse.id, userId: dbUser.id } },
          create: { courseId: dbCourse.id, userId: dbUser.id },
          update: {},
        });
        result.studentsSynced += 1;
      }

      const teachers = await client.listTeachers(course.id);
      for (const teacher of teachers) {
        const email = teacher.profile.emailAddress;
        if (!email) continue;

        await db.user.upsert({
          where: { googleId: teacher.profile.id },
          create: {
            googleId: teacher.profile.id,
            email,
            name: teacher.profile.name?.fullName ?? email,
            role: "TEACHER",
            taughtCourses: { connect: { id: dbCourse.id } },
          },
          update: {
            email,
            name: teacher.profile.name?.fullName ?? email,
            taughtCourses: { connect: { id: dbCourse.id } },
          },
        });
        result.teachersSynced += 1;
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
