import { beforeEach, expect, it } from "vitest";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getProfile } from "@/lib/db/queries/profile";
import { updateProfile } from "@/lib/domain/profile";
import { createExpense, editExpense } from "@/lib/domain/expenses";
import { getExpenseById } from "@/lib/db/queries/expenses";
import { categoryPreferencesSchema } from "@/lib/validation/category";
import { removeCategory, categoryOptions } from "@/lib/domain/category-options";

let owner: string;
let other: string;
it("deletes categories only for the viewer while keeping recorded expenses and other users unchanged", async () => {
  const id = await createExpense(
    owner,
    {
      category: "Food",
      amount: 100,
      currency: "INR",
      date: "2026-11-18",
      splitType: "EQUAL",
      participants: [{ userId: owner, paid: 100 }],
    },
    createId(),
  );
  const defaults = categoryPreferencesSchema.parse({});
  const preferences = removeCategory(removeCategory(defaults, "Food"), "Other");
  await updateProfile(owner, { categoryPreferences: preferences });
  expect((await getProfile(owner)).categoryPreferences).toEqual(preferences);
  expect(
    categoryOptions((await getProfile(owner)).categoryPreferences),
  ).not.toContain("Food");
  expect((await getProfile(other)).categoryPreferences).toEqual(defaults);
  expect(await getExpenseById(owner, id)).toMatchObject({
    category: "Food",
    version: 1,
    amount: 100,
  });
  await editExpense(owner, id, { version: 1, notes: "Still editable" });
  expect(await getExpenseById(owner, id)).toMatchObject({
    category: "Food",
    version: 2,
    notes: "Still editable",
  });
});
beforeEach(async () => {
  owner = createId();
  other = createId();
  await db.insert(users).values(
    [owner, other].map((id) => ({
      id,
      name: "Category fixture",
      email: id + "@example.test",
      emailVerified: true,
    })),
  );
});

it("persists private custom categories and ordered pins independently of other profile fields", async () => {
  const defaults = categoryPreferencesSchema.parse({});
  expect((await getProfile(owner)).categoryPreferences).toEqual(defaults);
  const preferences = { custom: ["Coffee"], pinned: ["Food", "Coffee"] };
  const updated = await updateProfile(owner, {
    categoryPreferences: preferences,
  });
  expect(updated.categoryPreferences).toEqual(preferences);
  await updateProfile(owner, { name: "Changed name" });
  expect((await getProfile(owner)).categoryPreferences).toEqual(preferences);
  expect((await getProfile(other)).categoryPreferences).toEqual(defaults);
  await expect(
    updateProfile(owner, {
      categoryPreferences: { custom: ["Food"], pinned: [] },
    }),
  ).rejects.toThrow();
  expect((await getProfile(owner)).categoryPreferences).toEqual(preferences);
});

it("blocks inactive users from saving category preferences", async () => {
  await db
    .update(users)
    .set({ status: "INVITED", emailVerified: false })
    .where(eq(users.id, owner));
  await expect(
    updateProfile(owner, {
      categoryPreferences: { custom: ["Coffee"], pinned: [] },
    }),
  ).rejects.toMatchObject({ statusCode: 401 });
});

it("preserves historical labels and supports new labels through expense writes", async () => {
  for (const category of ["Rent", "Utilities", "Bills", "Coffee"]) {
    const id = await createExpense(
      owner,
      {
        category,
        amount: 123,
        currency: "INR",
        date: "2026-11-16",
        splitType: "EQUAL",
        participants: [{ userId: owner, paid: 123 }],
      },
      createId(),
    );
    await editExpense(owner, id, { version: 1, notes: "Details only" });
    expect((await getExpenseById(owner, id))?.category).toBe(category);
  }
});
