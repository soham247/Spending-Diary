import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { SESSION_NOTICE_COOKIE } from "@/lib/auth/session-notice";
import { getPageSession } from "@/lib/auth/guards";
import { safeRedirect } from "@/lib/utils/url";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in — Spending Diary",
  description: "Sign in to split costs with friends and track your spending.",
};

interface Props {
  searchParams: Promise<{
    callbackUrl?: string;
    invite?: string;
  }>;
}

export default async function LoginPage({ searchParams }: Props) {
  const { callbackUrl, invite } = await searchParams;
  const cookieStore = await cookies();
  const hasSessionCookie =
    cookieStore.has("better-auth.session_token") ||
    cookieStore.has("__Secure-better-auth.session_token");
  const recoveryRequired =
    hasSessionCookie ||
    cookieStore.get(SESSION_NOTICE_COOKIE)?.value === "session-expired";

  // If the user already has a valid session, skip login
  const { session, unavailable } = await getPageSession();
  if (session) {
    const destination = safeRedirect(callbackUrl, "/home");
    redirect(destination);
  }

  const callbackSafe = safeRedirect(callbackUrl, "/home");

  return (
    <LoginForm
      callbackUrl={callbackSafe}
      inviteToken={invite}
      sessionNotice={
        unavailable
          ? "session-unavailable"
          : recoveryRequired
            ? "session-expired"
            : undefined
      }
    />
  );
}
