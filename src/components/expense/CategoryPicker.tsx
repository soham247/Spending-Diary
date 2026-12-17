"use client";

import { useId, useState, type Ref } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { ZodError } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useCategories } from "@/hooks/use-categories";

export function CategoryPicker({
  value,
  onChange,
  onBlur,
  disabled,
  ref,
  invalid,
  describedBy,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  disabled: boolean;
  ref?: Ref<HTMLButtonElement>;
  invalid: boolean;
  describedBy: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const categories = useCategories(search, value);
  const busy = disabled || categories.isSaving;
  function select(name: string) {
    onChange(name);
    onBlur();
    setOpen(false);
    setSearch("");
    setError("");
  }
  async function create() {
    if (busy) return;
    setError("");
    try {
      const saved = await categories.createCategory(search);
      select(saved);
      toast.success("Category added");
    } catch (error) {
      setError(
        error instanceof ZodError
          ? (error.issues[0]?.message ?? "Check the category name")
          : error instanceof Error
            ? error.message
            : "Could not add category. Try again.",
      );
    }
  }
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Category</Label>
      <Popover
        modal
        open={open}
        onOpenChange={(next) => {
          if (categories.isSaving) return;
          setOpen(next);
          setError("");
          if (!next) {
            setSearch("");
            onBlur();
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            id={id}
            ref={ref}
            type="button"
            role="combobox"
            aria-label="Category"
            aria-expanded={open}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onBlur={onBlur}
            variant="outline"
            disabled={busy}
            className="group/category h-auto min-h-11 w-full min-w-0 justify-between whitespace-normal text-left font-normal"
          >
            <span className="min-w-0 break-words">
              {value || "Choose category"}
            </span>
            <ChevronDown
              aria-hidden="true"
              className="shrink-0 text-muted-foreground transition-transform group-aria-expanded/category:rotate-180 motion-reduce:transition-none"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={8}
          collisionPadding={16}
          className="max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) gap-0 overflow-hidden border border-border p-0 ring-0"
          aria-label="Choose category"
        >
          <Command
            shouldFilter={false}
            defaultValue={value}
            className="h-auto min-h-0 flex-1 rounded-none! p-0 [&_[data-slot=command-input-wrapper]]:shrink-0 [&_[data-slot=command-input-wrapper]]:border-b [&_[data-slot=command-input-wrapper]]:border-border [&_[data-slot=command-input-wrapper]]:px-3 [&_[data-slot=command-input-wrapper]]:py-0 [&_[data-slot=input-group]]:min-h-11 [&_[data-slot=input-group]]:gap-2 [&_[data-slot=input-group]]:border-0 [&_[data-slot=input-group]]:bg-transparent! [&_[data-slot=input-group-addon]]:pl-0!"
          >
            <CommandInput
              aria-label="Search categories"
              placeholder="Search categories"
              className="min-h-11 text-base placeholder:text-muted-foreground sm:text-sm"
              value={search}
              onValueChange={(next) => {
                setSearch(next);
                setError("");
              }}
              maxLength={64}
              disabled={busy}
            />
            <CommandList className="min-h-0 max-h-56 overscroll-contain p-1.5">
              {categories.options.map((category) => (
                <CommandItem
                  key={category}
                  value={category}
                  data-checked={value === category}
                  disabled={busy}
                  onSelect={() => select(category)}
                  className="min-h-11 cursor-pointer whitespace-normal break-words rounded-md px-3 data-[checked=true]:font-semibold"
                >
                  <span className="min-w-0 flex-1 break-words">{category}</span>
                </CommandItem>
              ))}
              {!categories.options.length &&
                categories.canCreate &&
                !categories.isLoading &&
                !categories.isError && (
                  <CommandItem
                    value={"create:" + search.trim()}
                    disabled={busy}
                    onSelect={() => void create()}
                    className="min-h-11 cursor-pointer whitespace-normal break-words rounded-md px-3"
                  >
                    <Plus aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {categories.isSaving
                        ? "Adding…"
                        : `Add category "${search.trim()}"`}
                    </span>
                  </CommandItem>
                )}
              {!categories.isLoading &&
                !categories.isError &&
                !categories.canCreate && (
                  <CommandEmpty className="px-3 py-4 text-muted-foreground">
                    {search.trim()
                      ? "No matching categories. Try a different name."
                      : "No categories available. Search to add one."}
                  </CommandEmpty>
                )}
            </CommandList>
          </Command>
          {categories.isLoading && (
            <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
              Loading categories…
            </p>
          )}
          {categories.isError && (
            <div className="space-y-2 p-3">
              <p role="status" className="text-sm text-destructive">
                Could not load your saved categories.
              </p>
              <Button type="button" variant="outline" onClick={categories.retry}>
                Retry categories
              </Button>
            </div>
          )}
          <p role="status" className="border-t border-border px-3 py-2 text-sm text-destructive empty:sr-only">
            {error}
          </p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
