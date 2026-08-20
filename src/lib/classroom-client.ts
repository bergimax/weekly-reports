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

export interface ClassroomClient {
  listCourses(): Promise<ClassroomCourse[]>;
  listStudents(courseId: string): Promise<ClassroomStudent[]>;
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
  };
}
