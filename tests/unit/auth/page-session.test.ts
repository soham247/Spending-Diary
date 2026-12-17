import { beforeEach, describe, expect, it, vi } from "vitest";
import { APIError } from "better-auth/api";
import { assertServerSession, getPageSession } from "@/lib/auth/guards";
import { PROTECTED_REQUEST_PATH_HEADER } from "@/lib/auth/session-notice";

const { getSession, requestHeaders } = vi.hoisted(() => ({
  getSession: vi.fn(),
  requestHeaders: vi.fn(),
}));
vi.mock("@/lib/auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: requestHeaders }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("redirect:" + url);
  },
}));

beforeEach(() => {
  getSession.mockReset();
  requestHeaders.mockResolvedValue(new Headers());
});

describe("page session recovery", () => {
  it("redirects missing sessions to sign-in when no request path is available", async () => {
    getSession.mockResolvedValue(null);
    await expect(assertServerSession()).rejects.toThrow("redirect:/login");
  });

  it("preserves the protected path and query when the session is stale", async () => {
    requestHeaders.mockResolvedValue(
      new Headers({
        [PROTECTED_REQUEST_PATH_HEADER]: "/expenses?month=2026-11&sort=latest",
      }),
    );
    getSession.mockResolvedValue(null);
    await expect(assertServerSession()).rejects.toThrow(
      "redirect:/login?callbackUrl=%2Fexpenses%3Fmonth%3D2026-11%26sort%3Dlatest",
    );
  });

  it("ignores a request path that would redirect outside the app", async () => {
    requestHeaders.mockResolvedValue(
      new Headers({ [PROTECTED_REQUEST_PATH_HEADER]: "//example.com" }),
    );
    getSession.mockResolvedValue(null);
    await expect(assertServerSession()).rejects.toThrow("redirect:/login");
  });

  it("handles an unauthorized session refresh as expiry", async () => {
    getSession.mockRejectedValue(
      new APIError("UNAUTHORIZED", {
        code: "FAILED_TO_GET_SESSION",
        message: "Failed to get session",
      }),
    );
    await expect(getPageSession()).resolves.toEqual({
      session: null,
      unavailable: false,
    });
  });

  it("recovers from failed database lookup without calling it expiry", async () => {
    getSession.mockRejectedValue(
      new APIError("INTERNAL_SERVER_ERROR", {
        code: "FAILED_TO_GET_SESSION",
        message: "Failed to get session",
      }),
    );
    await expect(assertServerSession()).rejects.toThrow("redirect:/login");
    await expect(getPageSession()).resolves.toEqual({
      session: null,
      unavailable: true,
    });
  });

  it("does not swallow unrelated application errors", async () => {
    const error = new Error("unexpected failure");
    getSession.mockRejectedValue(error);
    await expect(getPageSession()).rejects.toBe(error);
  });

  it("keeps valid active sessions and rejects inactive identities", async () => {
    const user = {
      id: "viewer",
      email: "viewer@example.test",
      status: "ACTIVE",
      emailVerified: true,
    };
    getSession.mockResolvedValue({ user });
    await expect(assertServerSession()).resolves.toEqual({
      userId: user.id,
      email: user.email,
    });
    for (const fields of [
      { status: "INVITED" },
      { emailVerified: false },
      { deletedAt: new Date() },
    ]) {
      getSession.mockResolvedValue({ user: { ...user, ...fields } });
      await expect(assertServerSession()).rejects.toThrow("redirect:/login");
    }
  });
});
