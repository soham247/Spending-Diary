import type { Page } from "@playwright/test";

export async function openExpenseDetails(page: Page) {
  const details = page.getByLabel("Details (optional)");
  if (!(await details.isVisible())) {
    await page
      .getByRole("button", {
        name: /^(Today|\d{4}-\d{2}-\d{2}) — Details$|^Date and details$/,
      })
      .click();
  }
  return details;
}

export async function fillExpenseDetails(page: Page, value: string) {
  await (await openExpenseDetails(page)).fill(value);
}
