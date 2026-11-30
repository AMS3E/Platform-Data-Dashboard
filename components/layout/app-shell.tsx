"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStatisticsRefresh } from "@/hooks/use-statistics-refresh";
import { useStoredValue, writeStored } from "@/lib/browser-store";
import { cn } from "@/lib/utils";
import { DateRangePicker } from "./date-range-picker";
import { GlobalSearch } from "./global-search";
import { NotificationsMenu } from "./notifications-menu";
import { SidebarContent } from "./sidebar";
import { UserMenu } from "./user-menu";

const COLLAPSED_KEY = "pdd.sidebar.collapsed";

export function AppShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = useStoredValue(COLLAPSED_KEY) === "1";
  const drawerRef = useRef<HTMLDialogElement>(null);
  useStatisticsRefresh();

  function toggleCollapsed() {
    writeStored(COLLAPSED_KEY, collapsed ? "0" : "1");
  }

  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;
    if (drawerOpen && !drawer.open && typeof drawer.showModal === "function") drawer.showModal();
    if (!drawerOpen && drawer.open && typeof drawer.close === "function") drawer.close();
  }, [drawerOpen]);

  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-raised focus:px-3 focus:py-2 focus:shadow-popover"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r border-border bg-sidebar transition-[width] duration-200 lg:block",
          collapsed ? "w-14" : "w-60",
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      </aside>

      <dialog
        ref={drawerRef}
        onClose={() => setDrawerOpen(false)}
        aria-label="Navigation"
        className="m-0 h-full max-h-none w-72 max-w-[85vw] border-r border-border bg-sidebar p-0 text-foreground"
      >
        {drawerOpen ? (
          <div className="relative h-full">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute right-2 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </div>
        ) : null}
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:gap-3 sm:px-6">
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <GlobalSearch />
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <DateRangePicker />
            <NotificationsMenu />
            <UserMenu />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
