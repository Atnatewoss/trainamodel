"use client";

import { Combobox } from "@base-ui/react/combobox";
import { CaretDown, Check, MagnifyingGlass } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

export interface SearchOption {
  value: string;
  label: string;
  description?: string;
  meta?: string;
  disabled?: boolean;
}

export function SearchSelect({
  id,
  options,
  value,
  onChange,
  placeholder = "Select…",
  emptyMessage = "No matches.",
  disabled = false,
  className,
  ariaLabel,
}: {
  id?: string;
  options: SearchOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const selected = options.find((option) => option.value === value) ?? null;

  return (
    <Combobox.Root
      items={options}
      value={selected}
      onValueChange={(option) => onChange(option ? option.value : "")}
      disabled={disabled}
      itemToStringLabel={(option) => option?.label ?? ""}
      filter={(option, query) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return `${option.label} ${option.description ?? ""} ${option.meta ?? ""}`
          .toLowerCase()
          .includes(q);
      }}
    >
      <div className={cn("relative", className)}>
        <MagnifyingGlass
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle"
          aria-hidden="true"
        />
        <Combobox.Input
          id={id}
          aria-label={ariaLabel}
          placeholder={placeholder}
          className="field w-full pl-8 pr-8"
        />
        <Combobox.Trigger
          aria-label="Open options"
          className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:text-foreground"
        >
          <CaretDown className="size-3.5" />
        </Combobox.Trigger>
      </div>

      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} className="z-50">
          <Combobox.Popup className="max-h-72 w-[var(--anchor-width)] overflow-y-auto rounded-md border border-border bg-surface-overlay p-1 shadow-[var(--shadow-overlay)]">
            <Combobox.Empty className="px-3 py-6 text-center text-copy-13 text-muted">
              {emptyMessage}
            </Combobox.Empty>
            <Combobox.List>
              {(option: SearchOption) => (
                <Combobox.Item
                  key={option.value}
                  value={option}
                  disabled={option.disabled}
                  className="flex cursor-pointer items-start gap-2 rounded px-2.5 py-2 text-left transition-colors data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-surface-raised"
                >
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                    <Combobox.ItemIndicator>
                      <Check weight="bold" className="size-3.5 text-accent" />
                    </Combobox.ItemIndicator>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label-13 text-foreground">
                      {option.label}
                    </span>
                    {option.description ? (
                      <span className="mt-0.5 block truncate text-copy-12 text-muted">
                        {option.description}
                      </span>
                    ) : null}
                  </span>
                  {option.meta ? (
                    <span className="shrink-0 text-label-12-mono text-subtle">{option.meta}</span>
                  ) : null}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}