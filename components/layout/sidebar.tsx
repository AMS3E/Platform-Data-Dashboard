"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useEffect, useRef } from "react";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetIntegrationsQuery } from "@/features/integrations/api/integrations-api";
import { useGetSyncJobsQuery } from "@/features/sync/api/sync-api";
import { formatRelativeTime } from "@/lib/format";
import { cn, hasPermission } from "@/lib/utils";
import { baseApi } from "@/store/base-api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { BrandMark } from "./brand-mark";
import { BRAND, NAV_GROUPS, isActivePath } from "./nav-items";
import { UserMenu } from "./user-menu";

const ATTENTION_STATUSES = ["NEEDS_REAUTH", "PERMISSION_MISSING", "SYNC_FAILING"] as const;

/** Live sync summary: jobs in progress, accounts needing attention, time of the last successful sync. */
function SyncStatus({ collapsed }: { collapsed: boolean }) {
  const active = useGetSyncJobsQuery(
    { status: ["RUNNING", "QUEUED"], size: 1 },
    { pollingInterval: 15_000, skipPollingIfUnfocused: true },
  );
  const attention = useGetAccountsQuery(
    { status: [...ATTENTION_STATUSES], size: 1 },
    { pollingInterval: 60_000, skipPollingIfUnfocused: true },
  );
  const integrations = useGetIntegrationsQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });

  const running = active.data?.page.totalElements ?? 0;
  const needsAttention = attention.data?.page.totalElements ?? 0;

  // When the last running sync finishes, refresh everything that shows synced data.
  const dispatch = useAppDispatch();
  const previousRunning = useRef(running);
  useEffect(() => {
    if (previousRunning.current > 0 && running === 0) {
      dispatch(baseApi.util.invalidateTags(["Analytics", "Metrics", "Content", "Activity", "Account", "Integration", "Audience"]));
    }
    previousRunning.current = running;
  }, [running, dispatch]);
  const lastSync = (integrations.data?.items ?? [])
    .map((i) => i.lastSuccessfulSyncAt)
    .filter((v): v is string => !!v)
    .sort()
    .at(-1);
  // A sync can start and finish between two polls: a newer last-sync time also means new data.
  const previousLastSync = useRef(lastSync);
  useEffect(() => {
    if (previousLastSync.current && lastSync && lastSync !== previousLastSync.current) {
      dispatch(baseApi.util.invalidateTags(["Analytics", "Metrics", "Content", "Account", "Audience"]));
    }
    previousLastSync.current = lastSync;
  }, [lastSync, dispatch]);

  const state =
    running > 0
      ? { dot: "bg-info animate-pulse", title: `Syncing · ${running} job${running === 1 ? "" : "s"}`, href: "/sync-history" }
      : needsAttention > 0
        ? { dot: "bg-warning", title: `${needsAttention} account${needsAttention === 1 ? " needs" : "s need"} attention`, href: "/accounts" }
        : lastSync
          ? { dot: "bg-success", title: "All data synced", href: "/sync-history" }
          : { dot: "bg-subtle-foreground", title: "No syncs yet", href: "/platforms" };
  const detail = lastSync ? `Last sync ${formatRelativeTime(lastSync)}` : "Connect a platform to start";

  return (
    <Link
      href={state.href}
      title={collapsed ? `${state.title}. ${detail}` : undefined}
      aria-label={`Sync status: ${state.title}. ${detail}`}
      className={cn(
        "flex items-center gap-2.5 rounded-md border border-border bg-surface px-2.5 py-2 transition-colors hover:border-border-strong",
        collapsed && "justify-center border-transparent bg-transparent px-0",
      )}
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", state.dot)} aria-hidden="true" />
      {!collapsed ? (
        <span className="min-w-0" aria-live="polite">
          <span className="block truncate text-xs font-medium text-foreground">{state.title}</span>
          <span className="block truncate text-[11px] text-subtle-foreground">{detail}</span>
        </span>
      ) : null}
    </Link>
  );
}

export function SidebarContent({
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const permissions = useAppSelector((s) => s.auth.user?.permissions);

  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-14 shrink-0 items-center gap-2 px-3", collapsed && "justify-center px-0")}>
        <Link href="/overview" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5 rounded-md" aria-label={`${BRAND.name} home`}>
          <BrandMark />
          {!collapsed ? (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[13px] font-semibold text-foreground">{BRAND.name}</span>
              <span className="block truncate text-[11px] text-subtle-foreground">{BRAND.tagline}</span>
            </span>
          ) : null}
        </Link>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-2">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => !item.permission || hasPermission(permissions, item.permission));
          if (items.length === 0) return null;
          return (
            <div key={group.label} className="mb-4">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">{group.label}</p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
              )}
              <ul className="flex flex-col gap-0.5">
                {items.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? item.label : undefined}
                        aria-label={collapsed ? item.label : undefined}
                        className={cn(
                          "group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors",
                          collapsed && "justify-center px-0",
                          active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                        )}
                      >
                        {active ? (
                          <span className="absolute -left-2 top-1.5 bottom-1.5 w-[3px] rounded-r bg-primary" aria-hidden="true" />
                        ) : null}
                        <Icon className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "")} aria-hidden="true" />
                        {!collapsed ? <span className="truncate">{item.label}</span> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="flex shrink-0 flex-col gap-2 border-t border-border p-2">
        <SyncStatus collapsed={collapsed} />
        <UserMenu variant="sidebar" collapsed={collapsed} />
        {onToggleCollapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-subtle-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
            {!collapsed ? "Collapse" : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}
