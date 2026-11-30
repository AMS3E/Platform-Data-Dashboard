"use client";

import { useRouter } from "next/navigation";
import { ArrowUpRight, CornerDownLeft, FileText, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { Spinner } from "@/components/ui/spinner";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetContentQuery } from "@/features/analytics/api/analytics-api";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { platformByCode } from "@/lib/platforms";
import { cn, hasPermission } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { NAV_ITEMS } from "./nav-items";

interface Option {
  id: string;
  group: "Pages" | "Accounts" | "Content";
  label: string;
  hint?: string;
  icon: ReactNode;
  /** Internal route, or an external platform link (opened in a new tab). */
  href: string;
  external?: boolean;
}

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/** Search across pages, the user's accounts and their content titles (Ctrl+K or / to focus). */
export function GlobalSearch() {
  const router = useRouter();
  const permissions = useAppSelector((s) => s.auth.user?.permissions);
  const { range } = useDateFilters();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const term = useDebounced(query.trim(), 250);
  const searching = term.length >= 2;

  const accounts = useGetAccountsQuery({ q: term, size: 5 }, { skip: !searching });
  const content = useGetContentQuery({ from: range.from, to: range.to, q: term, size: 5 }, { skip: !searching });

  const options = useMemo<Option[]>(() => {
    const lower = query.trim().toLowerCase();
    if (!lower) return [];
    const pages: Option[] = NAV_ITEMS.filter((item) => !item.permission || hasPermission(permissions, item.permission))
      .filter((item) => `${item.label} ${item.keywords ?? ""}`.toLowerCase().includes(lower))
      .slice(0, 4)
      .map((item) => {
        const Icon = item.icon;
        return { id: `page-${item.href}`, group: "Pages", label: item.label, icon: <Icon className="h-4 w-4" />, href: item.href };
      });
    if (!searching) return pages;
    const accountOptions: Option[] = (accounts.data?.items ?? []).map((a) => ({
      id: `account-${a.id}`,
      group: "Accounts",
      label: a.displayName,
      hint: `${platformByCode(a.platform).name}${a.handle ? ` · ${a.handle}` : ""}`,
      icon: <AccountAvatar src={a.avatarUrl} name={a.displayName} platform={a.platform} size="sm" />,
      href: `/analytics/${platformByCode(a.platform).slug}/${a.id}`,
    }));
    const contentOptions: Option[] = (content.data?.items ?? []).map((c) => ({
      id: `content-${c.id}`,
      group: "Content",
      label: c.title || c.externalContentId,
      hint: platformByCode(c.platform).name,
      icon: <PlatformLogo platform={c.platform} decorative className="h-4 w-4" />,
      href: c.permalink ?? `/content?q=${encodeURIComponent(term)}`,
      external: !!c.permalink,
    }));
    const all: Option[] = [...pages, ...accountOptions, ...contentOptions];
    all.push({
      id: "content-all",
      group: "Content",
      label: `All content matching “${term}”`,
      icon: <FileText className="h-4 w-4" />,
      href: `/content?q=${encodeURIComponent(term)}`,
    });
    return all;
  }, [query, searching, term, permissions, accounts.data, content.data]);

  const loading = searching && (accounts.isFetching || content.isFetching);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  function go(option: Option) {
    setOpen(false);
    setQuery("");
    (document.activeElement as HTMLElement | null)?.blur();
    if (option.external) window.open(option.href, "_blank", "noopener,noreferrer");
    else router.push(option.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!options.length) return;
      setOpen(true);
      setActive((i) => (i + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (event.key === "Enter") {
      const option = options[active];
      if (open && option) {
        event.preventDefault();
        go(option);
      }
    } else if (event.key === "Escape") {
      if (query) setQuery("");
      else event.currentTarget.blur();
      setOpen(false);
    }
  }

  const showPanel = open && query.trim().length > 0;
  const groups = (["Pages", "Accounts", "Content"] as const).map((group) => ({
    group,
    items: options.map((o, index) => ({ o, index })).filter(({ o }) => o.group === group),
  }));

  return (
    <div ref={rootRef} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search pages, accounts and content"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && options[active] ? `${listId}-${active}` : undefined}
        placeholder="Search…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-8 w-full rounded-md border border-border bg-surface pl-8 pr-12 text-[13px] text-foreground transition-colors placeholder:text-subtle-foreground hover:border-border-strong focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-border px-1.5 font-sans text-[10px] font-medium text-subtle-foreground sm:block">
        Ctrl K
      </kbd>
      {showPanel ? (
        <div
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="absolute left-0 top-full z-50 mt-1.5 max-h-[min(70vh,28rem)] w-[min(calc(100vw-2rem),28rem)] overflow-y-auto rounded-lg bg-surface-raised p-1 shadow-popover"
        >
          {options.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-3 py-6 text-[13px] text-muted-foreground">
              {loading || query.trim().length < 2 ? (
                query.trim().length < 2 ? "Type at least 2 characters to search accounts and content." : <Spinner label="Searching" />
              ) : (
                "No matches."
              )}
            </div>
          ) : (
            groups
              .filter((g) => g.items.length > 0)
              .map((g) => (
                <div key={g.group} role="group" aria-label={g.group} className="py-1">
                  <p className="px-2 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">{g.group}</p>
                  {g.items.map(({ o, index }) => (
                    <div
                      key={o.id}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === active}
                      onPointerMove={() => setActive(index)}
                      onClick={() => go(o)}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px]",
                        index === active ? "bg-muted text-foreground" : "text-foreground",
                      )}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center text-muted-foreground">{o.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{o.label}</span>
                        {o.hint ? <span className="block truncate text-xs text-subtle-foreground">{o.hint}</span> : null}
                      </span>
                      {o.external ? (
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-subtle-foreground" aria-label="Opens the platform in a new tab" />
                      ) : index === active ? (
                        <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-subtle-foreground" aria-hidden="true" />
                      ) : null}
                    </div>
                  ))}
                </div>
              ))
          )}
          {loading && options.length > 0 ? (
            <div className="flex items-center gap-2 px-2 py-1.5 text-xs text-subtle-foreground">
              <Spinner className="h-3 w-3" label="" /> Searching accounts and content…
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
