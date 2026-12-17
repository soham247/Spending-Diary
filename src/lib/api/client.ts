import { SESSION_NOTICE_COOKIE } from "@/lib/auth/session-notice";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export async function responseData<T>(response: Response): Promise<T> {
  if (response.status === 401 && typeof window !== "undefined") {
    const callbackUrl = window.location.pathname + window.location.search;
    document.cookie = `${SESSION_NOTICE_COOKIE}=session-expired; Path=/login; Max-Age=60; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
    window.location.replace(
      "/login?callbackUrl=" + encodeURIComponent(callbackUrl),
    );
  }
  const body = await response.json();
  if (!response.ok)
    throw new ApiError(
      response.status,
      body.error?.code ?? "REQUEST_FAILED",
      body.error?.message ??
        "Couldn't save. Check your connection and try again.",
      body.error?.fields,
      response.headers.has("Retry-After")
        ? Number(response.headers.get("Retry-After"))
        : undefined,
    );
  return body.data as T;
}
