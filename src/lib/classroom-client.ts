export type ClassroomCourse = {
  id: string;
  name: string;
};

export type ClassroomStudent = {
  profile: {
    id: string;
    emailAddress?: string;
    name?: { fullName?: string };
  };
};

export type ClassroomTeacher = {
  profile: {
    id: string;
    emailAddress?: string;
    name?: { fullName?: string };
  };
};

export interface ClassroomClient {
  listCourses(): Promise<ClassroomCourse[]>;
  listStudents(courseId: string): Promise<ClassroomStudent[]>;
  listTeachers(courseId: string): Promise<ClassroomTeacher[]>;
  /**
   * Posts an announcement to the course stream. `studentIds` (Classroom
   * user ids, i.e. our User.googleId) scopes visibility to just those
   * students via individualStudentsOptions; omitted means the whole class.
   * Requires classroom.announcements scope and that the caller is a
   * teacher of the course -- only teachers can create announcements.
   */
  createAnnouncement(courseId: string, text: string, studentIds?: string[]): Promise<void>;
}

async function fetchAllPages<T>(
  url: string,
  listKey: string,
  accessToken: string,
): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;

  do {
    const pageUrl = new URL(url);
    if (pageToken) pageUrl.searchParams.set("pageToken", pageToken);

    const res = await fetch(pageUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Classroom API ${res.status} on ${pageUrl.pathname}: ${await res.text()}`);
    }

    const body = (await res.json()) as Record<string, unknown>;
    items.push(...((body[listKey] as T[] | undefined) ?? []));
    pageToken = body.nextPageToken as string | undefined;
  } while (pageToken);

  return items;
}

export function createClassroomClient(accessToken: string): ClassroomClient {
  return {
    listCourses: () =>
      fetchAllPages<ClassroomCourse>(
        "https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE",
        "courses",
        accessToken,
      ),
    listStudents: (courseId: string) =>
      fetchAllPages<ClassroomStudent>(
        `https://classroom.googleapis.com/v1/courses/${courseId}/students`,
        "students",
        accessToken,
      ),
    listTeachers: (courseId: string) =>
      fetchAllPages<ClassroomTeacher>(
        `https://classroom.googleapis.com/v1/courses/${courseId}/teachers`,
        "teachers",
        accessToken,
      ),
    async createAnnouncement(courseId, text, studentIds) {
      const res = await fetch(`https://classroom.googleapis.com/v1/courses/${courseId}/announcements`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          state: "PUBLISHED",
          ...(studentIds && studentIds.length > 0
            ? { assigneeMode: "INDIVIDUAL_STUDENTS", individualStudentsOptions: { studentIds } }
            : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`Classroom API ${res.status} on announcements.create: ${await res.text()}`);
      }
    },
  };
}
