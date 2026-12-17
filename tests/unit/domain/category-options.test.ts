import { describe, expect, it } from "vitest";
import {
  addCustomCategory,
  categoryOptions,
  toggleCategoryShortcut,
  removeCategory,
  restoreCategory,
  defaultExpenseCategory,
  canAddCategory,
} from "@/lib/domain/category-options";
import {
  categoryNameSchema,
  categoryPreferencesSchema,
  starterExpenseCategories,
} from "@/lib/validation/category";
import { createExpenseSchema } from "@/lib/validation/expense";

describe("category choices and shortcuts", () => {
  const defaults = categoryPreferencesSchema.parse({});
  it("deletes predefined and custom categories without changing the source catalog", () => {
    const custom = addCustomCategory(defaults, "Coffee").preferences;
    const removed = removeCategory(removeCategory(custom, "Food"), "Coffee");
    expect(removed.deleted).toEqual(["Food", "Coffee"]);
    expect(removed.pinned).not.toContain("Food");
    expect(removed.custom).toEqual(["Coffee"]);
    expect(categoryOptions(removed)).not.toContain("Food");
    expect(categoryOptions(removed)).not.toContain("Coffee");
    expect(categoryOptions(custom)).toContain("Food");
    expect(
      categoryOptions(toggleCategoryShortcut(removed, "Shopping")),
    ).not.toContain("Food");
  });
  it("restores deleted names through Settings or inline creation without duplicating them", () => {
    const removed = removeCategory(
      removeCategory(
        addCustomCategory(defaults, "Coffee").preferences,
        "Coffee",
      ),
      "Food",
    );
    const restored = restoreCategory(removed, "Coffee");
    expect(categoryOptions(restored)).toContain("Coffee");
    expect(restored.deleted).toEqual(["Food"]);
    expect(canAddCategory(removed, "food")).toBe(true);
    const added = addCustomCategory(removed, " food ");
    expect(added.name).toBe("Food");
    expect(added.preferences.custom).toEqual(["Coffee"]);
    expect(added.preferences.deleted).toEqual(["Coffee"]);
    expect(added.preferences.pinned).not.toContain("Food");
  });
  it("does not reintroduce deleted defaults but preserves an existing expense's label", () => {
    const withoutOther = removeCategory(defaults, "Other");
    expect(defaultExpenseCategory(withoutOther)).toBe("Food");
    const empty = categoryOptions(defaults).reduce(removeCategory, defaults);
    expect(categoryOptions(empty)).toEqual([]);
    expect(defaultExpenseCategory(empty)).toBe("");
    expect(categoryOptions(empty, "", "Food")).toEqual(["Food"]);
    expect(empty.deleted).toContain("Food");
    expect(canAddCategory(empty, "New category")).toBe(true);
  });
  it("rejects unknown, duplicate and simultaneously preferred deleted labels", () => {
    for (const preferences of [
      { custom: [], pinned: [], deleted: ["Missing"] },
      { custom: [], pinned: [], deleted: ["Food", "Food"] },
      { custom: [], pinned: ["Food"], deleted: ["Food"] },
    ])
      expect(categoryPreferencesSchema.safeParse(preferences).success).toBe(
        false,
      );
    expect(() =>
      toggleCategoryShortcut(removeCategory(defaults, "Food"), "Food"),
    ).toThrow();
  });
  it("starts with six categories and five stable shortcuts", () => {
    expect(starterExpenseCategories).toEqual([
      "Food",
      "Groceries",
      "Transport",
      "Bills",
      "Shopping",
      "Other",
    ]);
    expect(defaults.pinned).toEqual([
      "Food",
      "Groceries",
      "Transport",
      "Bills",
      "Shopping",
    ]);
    expect(categoryOptions(defaults)).toContain("Rent");
    expect(categoryOptions(defaults, "RENT")).toEqual(["Rent"]);
  });
  it("adds trimmed reusable names without changing shortcuts or the input", () => {
    const next = addCustomCategory(defaults, "  Coffee  ");
    expect(next.name).toBe("Coffee");
    expect(next.preferences.custom).toEqual(["Coffee"]);
    expect(next.preferences.pinned).toEqual(defaults.pinned);
    expect(defaults.custom).toEqual([]);
    expect(categoryOptions(next.preferences, "cof")).toEqual(["Coffee"]);
  });
  it("lists preferred categories first without duplicating or hiding other choices", () => {
    const preferences = categoryPreferencesSchema.parse({
      custom: ["Coffee"],
      pinned: ["Coffee", "Travel"],
    });
    const options = categoryOptions(preferences);
    expect(options.slice(0, 2)).toEqual(["Coffee", "Travel"]);
    expect(options.filter((name) => name === "Travel")).toHaveLength(1);
    expect(options).toContain("Other");
    expect(categoryOptions(preferences, "food")).toEqual(["Food"]);
  });
  it("rejects duplicate names, unknown pins, control characters and oversized input", () => {
    for (const name of ["food", " RENT ", "", "a\nb", "x".repeat(65)]) {
      expect(() => addCustomCategory(defaults, name)).toThrow();
    }
    expect(
      categoryPreferencesSchema.safeParse({ custom: ["Coffee", "coffee"] })
        .success,
    ).toBe(false);
    expect(
      categoryPreferencesSchema.safeParse({ pinned: ["Unknown"] }).success,
    ).toBe(false);
    expect(
      categoryPreferencesSchema.safeParse({ pinned: ["Food", "Food"] }).success,
    ).toBe(false);
    expect(categoryNameSchema.parse("Café")).toBe("Café");
  });
  it("unpins before adding a shortcut and preserves order across subsequent selections", () => {
    const custom = addCustomCategory(defaults, "Coffee").preferences;
    expect(() => toggleCategoryShortcut(custom, "Coffee")).toThrow();
    const unpinned = toggleCategoryShortcut(custom, "Shopping");
    const pinned = toggleCategoryShortcut(unpinned, "Coffee");
    expect(pinned.pinned).toEqual([
      "Food",
      "Groceries",
      "Transport",
      "Bills",
      "Coffee",
    ]);
    categoryOptions(pinned, "Travel");
    expect(pinned.pinned).toEqual([
      "Food",
      "Groceries",
      "Transport",
      "Bills",
      "Coffee",
    ]);
  });
  it("preserves another member's category on edit and can explicitly save it as a shortcut", () => {
    expect(categoryOptions(defaults, "", "Office lunch")).toContain(
      "Office lunch",
    );
    expect(defaults.custom).toEqual([]);
    const next = toggleCategoryShortcut(
      toggleCategoryShortcut(defaults, "Shopping"),
      "Office lunch",
    );
    expect(next.custom).toEqual(["Office lunch"]);
    expect(next.pinned.at(-1)).toBe("Office lunch");
  });
  it("accepts both historical and custom expense labels without remapping them", () => {
    for (const category of ["Rent", "Utilities", "Bills", "Coffee"]) {
      const expense = createExpenseSchema.parse({
        category,
        amount: 100,
        currency: "INR",
        date: "2026-11-16",
        splitType: "EQUAL",
        participants: [{ userId: "viewer", paid: 100 }],
      });
      expect(expense.category).toBe(category);
    }
  });
});
