import { test, expect, type BrowserContext } from "@playwright/test";
import { readFileSync } from "node:fs";
const fixture = JSON.parse(
  readFileSync(".postman/local/local.environment.yaml", "utf8"),
) as { values: { key: string; value: string }[] };
const values = Object.fromEntries(
  fixture.values.map((item) => [item.key, item.value]),
);
const defaults = {
  custom: [],
  pinned: ["Food", "Groceries", "Transport", "Bills", "Shopping"],
};
async function prepare(context: BrowserContext) {
  const cookie = values.owner_cookie!;
  const separator = cookie.indexOf("=");
  await context.addCookies([
    {
      name: cookie.slice(0, separator),
      value: cookie.slice(separator + 1),
      url: values.base_url!,
    },
  ]);
  expect(
    (
      await context.request.patch("/api/me", {
        data: {
          completeOnboarding: true,
          notificationPrefs: { pushPrompted: true },
          categoryPreferences: defaults,
        },
      })
    ).ok(),
  ).toBe(true);
}
async function reset(context: BrowserContext) {
  expect(
    (
      await context.request.patch("/api/me", {
        data: { categoryPreferences: defaults },
      })
    ).ok(),
  ).toBe(true);
}

test("one searchable dropdown selects and creates categories without pin controls", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/expenses/new");
    const dropdown = page.getByRole("combobox", {
      name: "Category",
      exact: true,
    });
    await expect(dropdown).toContainText("Other");
    await expect(
      page.getByRole("button", {
        name: /^(Pin |Unpin |Add category|Manage shortcuts)/,
      }),
    ).toHaveCount(0);
    await page.getByLabel("Amount (INR)").fill("42");
    await dropdown.click();
    const search = page.getByRole("combobox", {
      name: "Search categories",
      exact: true,
    });
    await expect(search).toBeVisible();
    expect((await search.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await search.fill("rent");
    await expect(page.getByRole("option")).toHaveCount(1);
    await page.getByRole("option", { name: "Rent", exact: true }).click();
    await expect(dropdown).toContainText("Rent");
    await dropdown.click();
    await search.fill("food");
    await expect(
      page.getByRole("option", { name: /Add category/ }),
    ).toHaveCount(0);
    const name = "Coffee " + Date.now();
    await search.fill(name);
    await expect(
      page.getByRole("option", { name: /Add category/ }),
    ).toBeVisible();
    await page.screenshot({
      path: ".postman/local/category-dropdown-search-mobile.png",
      fullPage: true,
      animations: "disabled",
    });
    await search.press("Enter");
    await expect(dropdown).toContainText(name);
    await expect(page).toHaveURL(/\/expenses\/new$/);
    await expect(page.getByLabel("Amount (INR)")).toHaveValue("42");
    await page.screenshot({
      path: ".postman/local/category-dropdown-mobile.png",
      fullPage: true,
    });
    await page.reload();
    await dropdown.click();
    await search.fill(name);
    await page.getByRole("option", { name, exact: true }).click();
    await page.getByLabel("Amount (INR)").fill("42");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  } finally {
    await reset(context);
  }
});

test("category creation failure preserves the search and expense draft for retry", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    await page.goto("/expenses/new");
    await page.getByLabel("Amount (INR)").fill("12.34");
    await page.getByRole("combobox", { name: "Category", exact: true }).click();
    const name = "Retry category " + Date.now();
    await page
      .getByRole("combobox", { name: "Search categories", exact: true })
      .fill(name);
    await page.route("**/api/me", async (route) => {
      if (route.request().method() === "PATCH")
        await route.fulfill({
          status: 503,
          json: {
            error: {
              code: "UNAVAILABLE",
              message: "Could not add category. Try again.",
            },
          },
        });
      else await route.continue();
    });
    await page.getByRole("option", { name: /Add category/ }).click();
    await expect(
      page.getByText("Could not add category. Try again.", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Search categories", exact: true }),
    ).toHaveValue(name);
    await expect(page.getByLabel("Amount (INR)")).toHaveValue("12.34");
    await page.unroute("**/api/me");
    await page.getByRole("option", { name: /Add category/ }).click();
    await expect(
      page.getByRole("combobox", { name: "Category", exact: true }),
    ).toContainText(name);
  } finally {
    await reset(context);
  }
});

test("preferred categories are managed in Settings and appear first in the dropdown", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings");
    const section = page.getByRole("region", {
      name: "Categories",
      exact: true,
    });
    const profileName = await page.getByLabel("Display name").inputValue();
    await page.getByLabel("Display name").fill("Unsaved name");
    await expect(
      section.getByRole("switch", { name: "Prefer Travel", exact: true }),
    ).toBeDisabled();
    await page.route("**/api/me", async (route) => {
      if (route.request().method() === "PATCH")
        await route.fulfill({
          status: 503,
          json: {
            error: {
              code: "UNAVAILABLE",
              message: "Could not save preferences. Try again.",
            },
          },
        });
      else await route.continue();
    });
    await section
      .getByRole("switch", { name: "Prefer Shopping", exact: true })
      .click();
    await expect(
      section.getByText("Could not save preferences. Try again.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      section.getByRole("switch", { name: "Prefer Shopping", exact: true }),
    ).toBeChecked();
    await expect(page.getByLabel("Display name")).toHaveValue("Unsaved name");
    await page.unroute("**/api/me");
    await section
      .getByRole("switch", { name: "Prefer Shopping", exact: true })
      .click();
    await expect(
      section.getByRole("switch", { name: "Prefer Travel", exact: true }),
    ).toBeEnabled();
    await section
      .getByRole("switch", { name: "Prefer Travel", exact: true })
      .click();
    await expect(
      section.getByRole("switch", { name: "Prefer Travel", exact: true }),
    ).toBeChecked();
    await expect(page.getByLabel("Display name")).toHaveValue("Unsaved name");
    await page.getByLabel("Display name").fill(profileName);
    await page.goto("/expenses/new");
    await page.getByRole("combobox", { name: "Category", exact: true }).click();
    await expect(page.getByRole("option").nth(4)).toHaveText("Travel");
    await page
      .getByRole("combobox", { name: "Search categories", exact: true })
      .press("Escape");
    await expect(
      page.getByRole("combobox", { name: "Category", exact: true }),
    ).toBeFocused();
  } finally {
    await reset(context);
  }
});

test("long custom names fit the searchable dropdown on mobile", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    const name = "C".repeat(64);
    expect(
      (
        await context.request.patch("/api/me", {
          data: { categoryPreferences: { custom: [name], pinned: [name] } },
        })
      ).ok(),
    ).toBe(true);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/expenses/new");
    const dropdown = page.getByRole("combobox", {
      name: "Category",
      exact: true,
    });
    await dropdown.click();
    await page
      .getByRole("combobox", { name: "Search categories", exact: true })
      .fill(name);
    await page.getByRole("option", { name, exact: true }).click();
    await expect(dropdown).toContainText(name);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await reset(context);
  }
});

test("predefined and custom categories can be deleted per user and restored without changing history", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    expect(
      (
        await context.request.patch("/api/me", {
          data: {
            categoryPreferences: {
              custom: ["Coffee"],
              pinned: ["Food", "Coffee"],
            },
          },
        })
      ).ok(),
    ).toBe(true);
    const created = await context.request.post("/api/expenses", {
      data: {
        category: "Food",
        amount: 100,
        currency: "INR",
        date: "2026-11-18",
        splitType: "EQUAL",
        participants: [{ userId: values.owner_id, paid: 100 }],
      },
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    expect(created.ok()).toBe(true);
    const id = (await created.json()).data.id;
    await page.goto("/settings");
    let section = page.getByRole("region", { name: "Categories", exact: true });
    await section
      .getByRole("button", { name: "Delete Food", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(
      section.getByRole("button", { name: "Delete Food", exact: true }),
    ).toBeVisible();
    await section
      .getByRole("button", { name: "Delete Food", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete category", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(
      section.getByRole("button", { name: "Delete Food", exact: true }),
    ).toHaveCount(0);
    let preferences = (await (await context.request.get("/api/me")).json()).data
      .categoryPreferences;
    expect(preferences.deleted).toContain("Food");
    expect(preferences.pinned).not.toContain("Food");
    const other = await context.request.get("/api/me", {
      headers: { Cookie: values.friend_cookie! },
    });
    expect(other.ok()).toBe(true);
    expect(
      (await other.json()).data.categoryPreferences.deleted ?? [],
    ).not.toContain("Food");
    await page.goto("/expenses/new");
    await page.getByRole("combobox", { name: "Category", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Search categories", exact: true })
      .fill("Food");
    await expect(
      page.getByRole("option", { name: "Food", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("option", { name: /Add category/ }),
    ).toBeVisible();
    await page
      .getByRole("combobox", { name: "Search categories", exact: true })
      .press("Escape");
    await page.goto("/expenses/" + id + "/edit");
    await expect(
      page.getByRole("combobox", { name: "Category", exact: true }),
    ).toContainText("Food");
    const expense = (
      await (await context.request.get("/api/expenses/" + id)).json()
    ).data;
    expect(expense).toMatchObject({
      category: "Food",
      amount: 100,
      version: 1,
    });
    await page.goto("/settings");
    section = page.getByRole("region", { name: "Categories", exact: true });
    await section
      .getByRole("button", { name: "Delete Coffee", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete category", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(
      section.getByRole("button", { name: "Restore Coffee", exact: true }),
    ).toBeVisible();
    await section
      .getByRole("button", { name: "Restore Food", exact: true })
      .click();
    await expect(
      section.getByRole("button", { name: "Delete Food", exact: true }),
    ).toBeVisible();
    await section
      .getByRole("button", { name: "Restore Coffee", exact: true })
      .click();
    await expect(
      section.getByRole("button", { name: "Delete Coffee", exact: true }),
    ).toBeVisible();
    preferences = (await (await context.request.get("/api/me")).json()).data
      .categoryPreferences;
    expect(preferences.deleted).toEqual([]);
  } finally {
    await reset(context);
  }
});

test("category delete failures keep the confirmation open and allow retry", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    await page.goto("/settings");
    const section = page.getByRole("region", {
      name: "Categories",
      exact: true,
    });
    await section
      .getByRole("button", { name: "Delete Shopping", exact: true })
      .click();
    await page.route("**/api/me", async (route) => {
      if (route.request().method() === "PATCH")
        await route.fulfill({
          status: 503,
          json: {
            error: {
              code: "UNAVAILABLE",
              message: "Could not delete category. Try again.",
            },
          },
        });
      else await route.continue();
    });
    const dialog = page.getByRole("alertdialog");
    await dialog
      .getByRole("button", { name: "Delete category", exact: true })
      .click();
    await expect(
      dialog.getByText("Could not delete category. Try again.", {
        exact: true,
      }),
    ).toBeVisible();
    const preferences = (await (await context.request.get("/api/me")).json())
      .data.categoryPreferences;
    expect(preferences.pinned).toContain("Shopping");
    expect(preferences.deleted ?? []).not.toContain("Shopping");
    await page.unroute("**/api/me");
    await dialog
      .getByRole("button", { name: "Delete category", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(
      section.getByRole("button", { name: "Restore Shopping", exact: true }),
    ).toBeVisible();
  } finally {
    await reset(context);
  }
});

test("deleting every category leaves no default and inline add can restore a predefined label", async ({
  page,
  context,
}) => {
  await prepare(context);
  try {
    const deleted = [
      "Food",
      "Groceries",
      "Transport",
      "Bills",
      "Shopping",
      "Other",
      "Rent",
      "Utilities",
      "Entertainment",
      "Travel",
      "Health",
    ];
    expect(
      (
        await context.request.patch("/api/me", {
          data: { categoryPreferences: { custom: [], pinned: [], deleted } },
        })
      ).ok(),
    ).toBe(true);
    await page.goto("/expenses/new");
    const dropdown = page.getByRole("combobox", {
      name: "Category",
      exact: true,
    });
    await expect(dropdown).toContainText("Choose category");
    await dropdown.click();
    await expect(page.getByRole("option")).toHaveCount(0);
    await page
      .getByRole("combobox", { name: "Search categories", exact: true })
      .fill("food");
    await page.getByRole("option", { name: /Add category/ }).click();
    await expect(dropdown).toContainText("Food");
    const preferences = (await (await context.request.get("/api/me")).json())
      .data.categoryPreferences;
    expect(preferences.custom).toEqual([]);
    expect(preferences.deleted).not.toContain("Food");
    expect(preferences.deleted).toContain("Other");
  } finally {
    await reset(context);
  }
});
