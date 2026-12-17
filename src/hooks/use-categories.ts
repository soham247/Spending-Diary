"use client";
import { useProfile, useUpdateProfile } from "./use-profile";
import {
  addCustomCategory,
  categoryOptions,
  toggleCategoryShortcut,
  defaultExpenseCategory,
  removeCategory,
  restoreCategory,
  canAddCategory,
} from "@/lib/domain/category-options";
import { categoryPreferencesSchema } from "@/lib/validation/category";

const defaults = categoryPreferencesSchema.parse({});

export function useCategories(search: string, current: string) {
  const profile = useProfile();
  const update = useUpdateProfile();
  const preferences = profile.data?.categoryPreferences ?? defaults;
  return {
    options: categoryOptions(preferences, search, current),
    allOptions: categoryOptions(preferences, "", current),
    shortcuts: preferences.pinned,
    deletedCategories: preferences.deleted ?? [],
    defaultCategory: defaultExpenseCategory(preferences),
    isLoading: profile.isPending,
    isError: profile.isError,
    isSaving: update.isPending,
    retry: () => void profile.refetch(),
    canCreate: canAddCategory(preferences, search),
    async deleteCategory(name: string) {
      if (!profile.data || profile.isError)
        throw new Error("Reload your categories before saving changes");
      await update.mutateAsync({
        categoryPreferences: removeCategory(preferences, name),
      });
    },
    async restoreCategory(name: string) {
      if (!profile.data || profile.isError)
        throw new Error("Reload your categories before saving changes");
      await update.mutateAsync({
        categoryPreferences: restoreCategory(preferences, name),
      });
    },
    async createCategory(raw: string) {
      if (!profile.data || profile.isError)
        throw new Error("Reload your categories before saving changes");
      const next = addCustomCategory(preferences, raw);
      await update.mutateAsync({ categoryPreferences: next.preferences });
      return next.name;
    },
    async toggleShortcut(name: string) {
      if (!profile.data || profile.isError)
        throw new Error("Reload your categories before saving changes");
      if (!preferences.pinned.includes(name) && preferences.pinned.length === 5)
        throw new Error(
          "Unpin a shortcut first. You can pin up to five categories.",
        );
      await update.mutateAsync({
        categoryPreferences: toggleCategoryShortcut(preferences, name),
      });
    },
  };
}
