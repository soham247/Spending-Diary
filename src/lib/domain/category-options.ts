import {
  categoryNameSchema,
  categoryPreferencesSchema,
  historicalExpenseCategories,
  starterExpenseCategories,
  type CategoryPreferences,
} from "@/lib/validation/category";

export function categoryOptions(
  preferences: CategoryPreferences,
  search = "",
  current = "",
) {
  const deleted = new Set(preferences.deleted ?? []);
  const names = [
    ...new Set([
      ...preferences.pinned,
      ...starterExpenseCategories,
      ...historicalExpenseCategories,
      ...preferences.custom,
    ]),
  ].filter((name) => !deleted.has(name));
  if (current && !names.includes(current)) names.push(current);
  return names.filter((name) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );
}

export function addCustomCategory(
  preferences: CategoryPreferences,
  raw: string,
) {
  const name = categoryNameSchema.parse(raw);
  const existing = [
    ...starterExpenseCategories,
    ...historicalExpenseCategories,
    ...preferences.custom,
  ].find((item) => item.toLowerCase() === name.toLowerCase());
  if (existing && preferences.deleted?.includes(existing))
    return {
      name: existing,
      preferences: restoreCategory(preferences, existing),
    };
  return {
    name,
    preferences: categoryPreferencesSchema.parse({
      ...preferences,
      custom: [...preferences.custom, name],
    }),
  };
}

export function toggleCategoryShortcut(
  preferences: CategoryPreferences,
  name: string,
) {
  const pinned = preferences.pinned.includes(name);
  return categoryPreferencesSchema.parse({
    ...preferences,
    custom: categoryOptions(preferences).includes(name)
      ? preferences.custom
      : [...preferences.custom, name],
    pinned: pinned
      ? preferences.pinned.filter((item) => item !== name)
      : [...preferences.pinned, name],
  });
}

export function defaultExpenseCategory(preferences: CategoryPreferences) {
  const options = categoryOptions(preferences);
  return options.includes("Other") ? "Other" : (options[0] ?? "");
}

export function removeCategory(preferences: CategoryPreferences, name: string) {
  return categoryPreferencesSchema.parse({
    ...preferences,
    deleted: [...new Set([...(preferences.deleted ?? []), name])],
    pinned: preferences.pinned.filter((item) => item !== name),
  });
}

export function restoreCategory(
  preferences: CategoryPreferences,
  name: string,
) {
  return categoryPreferencesSchema.parse({
    ...preferences,
    deleted: (preferences.deleted ?? []).filter((item) => item !== name),
  });
}

export function canAddCategory(preferences: CategoryPreferences, raw: string) {
  try {
    addCustomCategory(preferences, raw);
    return true;
  } catch {
    return false;
  }
}
