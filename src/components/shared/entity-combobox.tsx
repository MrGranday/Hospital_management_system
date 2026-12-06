"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Loader2, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { EntityOption } from "@/lib/search/entity-search-schema";
import { cn } from "@/lib/utils";

type EntityComboboxProps = {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  defaultLabel?: string;
  onValueChange?: (id: string, option: EntityOption | null) => void;
  onSearch?: (query: string) => Promise<EntityOption[]>;
  localOptions?: EntityOption[];
  cacheKey?: string;
  placeholder?: string;
  emptyText?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

export function EntityCombobox({
  id,
  name,
  value: controlledValue,
  defaultValue = "",
  defaultLabel = "",
  onValueChange,
  onSearch,
  localOptions,
  cacheKey = "entity-search",
  placeholder = "Search by name or ID...",
  emptyText = "No matching records found.",
  required,
  disabled,
  className,
}: EntityComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const selectedId = controlledValue !== undefined ? controlledValue : uncontrolledValue;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedLabel, setSelectedLabel] = useState(defaultLabel);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const resolvedSelectedLabel = useMemo(() => {
    if (!selectedId) return "";
    const found = localOptions?.find((o) => o.id === selectedId);
    return found ? found.label : selectedLabel;
  }, [selectedId, localOptions, selectedLabel]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const shouldRemoteSearch = Boolean(onSearch) && debouncedQuery.length >= 2;

  const { data: remoteResults = [], isFetching } = useQuery({
    queryKey: [cacheKey, debouncedQuery],
    queryFn: () => onSearch!(debouncedQuery),
    enabled: shouldRemoteSearch,
    staleTime: 30_000,
  });

  const filteredOptions = useMemo(() => {
    if (shouldRemoteSearch) return remoteResults;
    if (!localOptions) return [];
    const q = query.trim().toLowerCase();
    if (!q) return localOptions.slice(0, 15);
    return localOptions
      .filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          opt.id.toLowerCase().includes(q) ||
          (opt.sublabel?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 15);
  }, [shouldRemoteSearch, remoteResults, localOptions, query]);

  function selectOption(option: EntityOption) {
    if (controlledValue === undefined) setUncontrolledValue(option.id);
    setSelectedLabel(option.label);
    setQuery("");
    setOpen(false);
    onValueChange?.(option.id, option);
  }

  function clearSelection() {
    if (controlledValue === undefined) setUncontrolledValue("");
    setSelectedLabel("");
    setQuery("");
    onValueChange?.("", null);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (event.key === "ArrowDown" || event.key === "Enter")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (filteredOptions.length ? (prev + 1) % filteredOptions.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length ? (prev - 1 + filteredOptions.length) % filteredOptions.length : 0,
      );
    } else if (event.key === "Enter" && filteredOptions[activeIndex]) {
      event.preventDefault();
      selectOption(filteredOptions[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const displayText = open ? query : resolvedSelectedLabel || selectedId || "";

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      {name ? <input type="hidden" name={name} value={selectedId} required={required} /> : null}

      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          disabled={disabled}
          value={displayText}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="flex h-9 w-full rounded-md border border-input bg-transparent pl-9 pr-14 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        <div className="absolute right-2 flex items-center gap-1">
          {isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
          {selectedId && !disabled ? (
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Clear selection"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </div>
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {onSearch && query.trim().length < 2 && (!localOptions || localOptions.length === 0) ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              Type at least 2 characters to search...
            </li>
          ) : filteredOptions.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              {isFetching ? "Searching..." : emptyText}
            </li>
          ) : (
            filteredOptions.map((option, index) => {
              const isSelected = option.id === selectedId;
              const isActive = index === activeIndex;
              return (
                <li
                  key={option.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(option);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-sm",
                    isActive ? "bg-accent text-accent-foreground" : "hover:bg-accent/50",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{option.label}</p>
                    {option.sublabel ? (
                      <p className="truncate text-xs text-muted-foreground">{option.sublabel}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {option.badge ? (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                        {option.badge}
                      </span>
                    ) : null}
                    {isSelected ? <Check className="h-4 w-4 text-primary" /> : null}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
