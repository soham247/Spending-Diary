"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/auth/auth-client";
import { toast } from "sonner";
import {
  SESSION_NOTICE_COOKIE,
  type SessionNotice,
} from "@/lib/auth/session-notice";

export function useSessionRecovery(notice?: SessionNotice) {
  const [pending, setPending] = useState(!!notice);
  const [failed, setFailed] = useState(false);
  const request = useRef<ReturnType<typeof signOut> | null>(null);

  useEffect(() => {
    if (!notice) return;
    toast.warning(
      notice === "session-expired"
        ? "Your session has expired. Please sign in again."
        : "We couldn't verify your session. Please sign in again.",
      { id: "session-recovery" },
    );
    let cancelled = false;
    request.current ??= signOut({ fetchOptions: { throw: true } });
    void request.current.then(
      () => {
        if (!cancelled) {
          document.cookie = `${SESSION_NOTICE_COOKIE}=; Path=/login; Max-Age=0; SameSite=Lax`;
          setPending(false);
        }
      },
      () => {
        if (!cancelled) {
          setPending(false);
          setFailed(true);
          toast.error(
            "Couldn't finish signing out. Check your connection and try again.",
            {
              id: "session-recovery",
              duration: Infinity,
              action: {
                label: "Try again",
                onClick: () => window.location.reload(),
              },
            },
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [notice]);

  return { pending, failed };
}
