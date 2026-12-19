import { NextResponse, type NextRequest } from "next/server";

/**
 * Fast redirect for visitors with no session cookie. This is a UX convenience only:
 * real authentication and role checks happen on the backend for every API request.
 */
const crossSite = (process.env.NEXT_PUBLIC_API_URL || "/api").startsWith("http");

export function proxy(req: NextRequest) {
  // In cross-site mode the session cookie belongs to the API domain and isn't visible here;
  // the client-side guard and the backend handle auth instead.
  if (crossSite) return NextResponse.next();
  const hasSession = req.cookies.has("lms_session");
  if (!hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}
export const config = { matcher: ["/admin/:path*", "/student/:path*"] };
