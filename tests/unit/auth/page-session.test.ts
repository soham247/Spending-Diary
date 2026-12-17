import { beforeEach, describe, expect, it, vi } from "vitest";
import { APIError } from "better-auth/api";
import { assertServerSession, getPageSession } from "@/lib/auth/guards";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("redirect:" + url);
  },
}));

beforeEach(() => {
  getSession.mockReset();
});

describe("page session recovery", () => {
  it("redirects missing sessions to sign-in with an expiry notice", async () => {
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
