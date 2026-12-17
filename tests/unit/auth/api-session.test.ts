import { afterEach, expect, it, vi } from "vitest";
import { ApiError, responseData } from "@/lib/api/client";

afterEach(() => vi.unstubAllGlobals());

it("returns to sign-in on API 401 and preserves the current destination", async () => {
  const replace = vi.fn();
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("window", {
    location: { pathname: "/expenses", search: "?month=2026-11", replace },
  });
  await expect(
    responseData(
      Response.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication required" } },
        { status: 401 },
      ),
    ),
  ).rejects.toBeInstanceOf(ApiError);
  expect(document.cookie).toContain("sd.session_notice=session-expired");
  expect(replace).toHaveBeenCalledWith(
    "/login?callbackUrl=%2Fexpenses%3Fmonth%3D2026-11",
  );
});

it("does not log out on a server failure or a permission denial", async () => {
  const replace = vi.fn();
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("window", { location: { replace } });
  for (const status of [403, 500, 503]) {
    await expect(
      responseData(
        Response.json(
          { error: { code: "FAILED", message: "Try again" } },
          { status },
        ),
      ),
    ).rejects.toBeInstanceOf(ApiError);
  }
  expect(replace).not.toHaveBeenCalled();
});
