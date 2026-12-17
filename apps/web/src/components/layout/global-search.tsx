"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowUpRight, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useClickOutside } from "@/hooks/use-click-outside";
import { searchWorkspace } from "@/features/dashboard/services/dashboard.service";
import type { GlobalSearchResult } from "@/types/dashboard";

const searchSchema = z.object({
  query: z.string().max(80),
});

type SearchFormValues = z.infer<typeof searchSchema>;

export function GlobalSearch() {
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { register, control, setValue, handleSubmit } = useForm<SearchFormValues>({
    resolver: zodResolver(searchSchema),
    defaultValues: { query: "" },
  });

  const queryValue = useWatch({ control, name: "query" }) ?? "";

  useClickOutside(containerRef, isOpen, () => setIsOpen(false));

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen(true);
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    let active = true;
    searchWorkspace(queryValue).then((items) => {
      if (active) setResults(items);
    });
    return () => {
      active = false;
    };
  }, [queryValue]);

  const { ref: formInputRef, ...registerProps } = register("query");

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <form
        role="search"
        onSubmit={handleSubmit(() => setIsOpen(true))}
        className="relative flex items-center"
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
        />
        <input
          {...registerProps}
          ref={(element) => {
            formInputRef(element);
            inputRef.current = element;
          }}
          type="search"
          aria-label="Global workspace search"
          placeholder="Search customers, partners, payouts, modules..."
          onFocus={() => setIsOpen(true)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/80 pr-16 pl-9 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
        />
        {queryValue ? (
          <button
            type="button"
            onClick={() => {
              setValue("query", "");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2.5 hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:inline-block">
            Ctrl K
          </kbd>
        )}
      </form>

      {isOpen ? (
        <div
          role="listbox"
          aria-label="Search results"
          className="absolute top-11 right-0 left-0 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            {queryValue.trim() ? "Matching Results" : "Quick Navigation"}
          </div>
          {results.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-slate-500">
              No workspace items match &ldquo;{queryValue}&rdquo;.
            </div>
          ) : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {results.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-slate-900">
                          {item.title}
                        </span>
                        <Badge variant={item.status === "active" ? "primary" : "default"}>
                          {item.category}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {item.subtitle}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
