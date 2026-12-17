"use client";

import { useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { ZodError } from "zod";
import { useCategories } from "@/hooks/use-categories";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LoadingState } from "@/components/common/LoadingState";
import { ErrorState } from "@/components/common/ErrorState";
import { SettingsSection } from "./SettingsSection";

export function CategorySettings() {
  const id = useId();
  const categories = useCategories("", "");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deletedOpen, setDeletedOpen] = useState(false);
  const deletedTrigger = useRef<HTMLButtonElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const deletedSuccessfully = useRef(false);
  async function remove() {
    if (!deleting) return;
    setDeleteError("");
    try {
      await categories.deleteCategory(deleting);
      deletedSuccessfully.current = true;
      setDeletedOpen(true);
      setDeleting(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Could not delete category. Try again.",
      );
    }
  }
  async function restore(name: string) {
    setError("");
    try {
      await categories.restoreCategory(name);
      requestAnimationFrame(() => hint.current?.focus());
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not restore category. Try again.",
      );
    }
  }
  async function toggle(name: string) {
    setError("");
    try {
      await categories.toggleShortcut(name);
    } catch (error) {
      setError(
        error instanceof ZodError
          ? (error.issues[0]?.message ?? "Check your preferred categories")
          : error instanceof Error
            ? error.message
            : "Could not save preferred categories. Try again.",
      );
    }
  }
  return (
    <SettingsSection title="Categories">
      <p ref={hint} tabIndex={-1} className="text-sm text-muted-foreground">
        Choose up to five preferred categories to show first in the expense
        dropdown. Unselect one to make room for another.
      </p>
      <p className="text-sm text-muted-foreground">
        Delete removes a category from your list only. Existing expenses keep
        their category labels.
      </p>
      {categories.isLoading ? (
        <LoadingState />
      ) : categories.isError ? (
        <ErrorState retry={categories.retry} />
      ) : (
        <>
          {!categories.allOptions.length && (
            <p className="text-sm text-muted-foreground">
              No categories left. Restore one below, or add one when recording
              an expense.
            </p>
          )}
          {!!categories.allOptions.length && (
            <Card className="gap-0 divide-y divide-border py-0">
              {categories.allOptions.map((name, index) => (
                <div
                  key={name}
                  className="flex min-h-14 items-center justify-between gap-3 px-4"
                >
                  <Label
                    className="min-w-0 flex-1 self-stretch break-words py-4"
                    htmlFor={id + index}
                  >
                    <span className="min-w-0 break-words">{name}</span>
                  </Label>
                  <Switch
                    id={id + index}
                    aria-label={"Prefer " + name}
                    checked={categories.shortcuts.includes(name)}
                    disabled={
                      categories.isSaving ||
                      (!categories.shortcuts.includes(name) &&
                        categories.shortcuts.length === 5)
                    }
                    onCheckedChange={() => void toggle(name)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-destructive"
                    aria-label={"Delete " + name}
                    title={"Delete " + name}
                    disabled={categories.isSaving}
                    onClick={() => {
                      setDeleteError("");
                      setDeleting(name);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </Card>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {categories.isSaving
              ? "Saving preferred categories…"
              : `${categories.shortcuts.length} of 5 preferred categories`}
          </p>
          {!!categories.deletedCategories.length && (
            <Accordion
              type="single"
              collapsible
              value={deletedOpen ? "deleted" : ""}
              onValueChange={(value) => setDeletedOpen(value === "deleted")}
            >
              <AccordionItem value="deleted">
                <AccordionTrigger ref={deletedTrigger}>
                  Deleted categories ({categories.deletedCategories.length})
                </AccordionTrigger>
                <AccordionContent className="space-y-2">
                  {categories.deletedCategories.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="min-w-0 break-words">{name}</span>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 shrink-0"
                        aria-label={"Restore " + name}
                        disabled={categories.isSaving}
                        onClick={() => void restore(name)}
                      >
                        Restore
                      </Button>
                    </div>
                  ))}
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          )}
        </>
      )}
      <p role="status" className="text-sm text-destructive">
        {error}
      </p>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !categories.isSaving) {
            setDeleting(null);
            setDeleteError("");
          }
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            if (deletedSuccessfully.current) {
              event.preventDefault();
              deletedSuccessfully.current = false;
              deletedTrigger.current?.focus();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              Delete {deleting}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the category from your list and preferred categories.
              Existing expenses keep this label. You can restore it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p role="status" className="text-sm text-destructive">
            {deleteError}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="min-h-11"
              disabled={categories.isSaving}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-11"
              disabled={categories.isSaving}
              onClick={(event) => {
                event.preventDefault();
                void remove();
              }}
            >
              {categories.isSaving ? "Deleting…" : "Delete category"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  );
}
