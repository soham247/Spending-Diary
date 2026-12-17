import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { safeRedirect } from "@/lib/utils/url";
import {
  PROTECTED_REQUEST_PATH_HEADER,
  SESSION_NOTICE_COOKIE,
} from "@/lib/auth/session-notice";

const SESSION_COOKIE = "better-auth.session_token";
const SECURE_SESSION_COOKIE = "__Secure-better-auth.session_token";

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const callbackUrl = safeRedirect(pathname + search);

  const hasSession =
    req.cookies.has(SESSION_COOKIE) || req.cookies.has(SECURE_SESSION_COOKIE);

  // No cookie → redirect to login with callbackUrl
  if (!hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("callbackUrl", callbackUrl);
    const response = NextResponse.redirect(url);
    response.cookies.set(SESSION_NOTICE_COOKIE, "session-expired", {
      path: "/login",
      maxAge: 60,
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
    });
    return response;
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(PROTECTED_REQUEST_PATH_HEADER, callbackUrl);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/home/:path*",
    "/groups/:path*",
    "/friends/:path*",
    "/expenses/:path*",
    "/settlements/:path*",
    "/activity/:path*",
    "/insights/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
  ],
};
