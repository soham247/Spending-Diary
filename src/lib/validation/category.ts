import { z } from "zod";

export const starterExpenseCategories = [
  "Food",
  "Groceries",
  "Transport",
  "Bills",
  "Shopping",
  "Other",
] as const;
export const historicalExpenseCategories = [
  "Rent",
  "Utilities",
  "Entertainment",
  "Travel",
  "Health",
] as const;
export const defaultCategoryShortcuts = [
  "Food",
  "Groceries",
  "Transport",
  "Bills",
  "Shopping",
];
export const categoryNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a category name")
  .max(64, "Use 64 characters or fewer")
  .regex(/^[^\p{C}]+$/u, "Use a single line without control characters");
export const categoryPreferencesSchema = z
  .strictObject({
    custom: z.array(categoryNameSchema).max(50).default([]),
    pinned: z
      .array(categoryNameSchema)
      .max(5)
      .default(defaultCategoryShortcuts),
    deleted: z.array(categoryNameSchema).max(61).optional(),
  })
  .superRefine((preferences, ctx) => {
    const builtIn = [
      ...starterExpenseCategories,
      ...historicalExpenseCategories,
    ];
    const names = new Set<string>(builtIn.map((name) => name.toLowerCase()));
    for (const [index, name] of preferences.custom.entries()) {
      const key = name.toLowerCase();
      if (names.has(key))
        ctx.addIssue({
          code: "custom",
          path: ["custom", index],
          message: "This category already exists",
        });
      names.add(key);
    }
    const known = [...builtIn, ...preferences.custom];
    const deleted = new Set<string>();
    for (const [index, name] of (preferences.deleted ?? []).entries()) {
      const key = name.toLowerCase();
      if (deleted.has(key) || !known.includes(name))
        ctx.addIssue({
          code: "custom",
          path: ["deleted", index],
          message: "Choose distinct categories from your list",
        });
      deleted.add(key);
    }
    const pinned = new Set<string>();
    for (const [index, name] of preferences.pinned.entries()) {
      const key = name.toLowerCase();
      if (pinned.has(key) || !known.includes(name) || deleted.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["pinned", index],
          message: "Choose distinct categories from your list",
        });
      }
      pinned.add(key);
    }
  });
export type CategoryPreferences = z.infer<typeof categoryPreferencesSchema>;
