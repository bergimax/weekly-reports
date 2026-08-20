import { cookies } from "next/headers";
import { getToken } from "next-auth/jwt";

/**
 * Server Actions don't get a Request object the way Route Handlers do, so
 * next-auth/jwt's getToken (which only needs req.cookies/req.headers) is
 * given a minimal stand-in built from next/headers' cookies() -- that
 * object already exposes the .getAll() shape getToken's SessionStore reads
 * cookies through.
 */
export async function getAccessTokenInServerAction(): Promise<string | undefined> {
  const cookieStore = await cookies();
  const token = await getToken({
    req: { cookies: cookieStore, headers: new Headers() } as never,
    secret: process.env.NEXTAUTH_SECRET,
  });
  return token?.accessToken;
}
