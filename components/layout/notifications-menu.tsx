"use client";

import Link from "next/link";
import { AlertCircle, Bell, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { useCallback } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { useGetActivityQuery } from "@/features/analytics/api/analytics-api";
import type { ActivityItem, ActivitySeverity } from "@/lib/api-types";
import { formatRelativeTime } from "@/lib/format";
import { useStoredValue, writeStored } from "@/lib/browser-store";
import { cn } from "@/lib/utils";

const SEEN_KEY = "pdd.activity.seenAt";

const SEVERITY: Record<ActivitySeverity, { icon: typeof Info; className: string; label: string }> = {
  SUCCESS: { icon: CheckCircle2, className: "text-success", label: "Success" },
  INFO: { icon: Info, className: "text-info", label: "Information" },
  WARNING: { icon: TriangleAlert, className: "text-warning", label: "Warning" },
  ERROR: { icon: AlertCircle, className: "text-danger", label: "Error" },
};

export function ActivityRow({ item }: { item: ActivityItem }) {
  const severity = SEVERITY[item.severity] ?? SEVERITY.INFO;
  const Icon = severity.icon;
  return (
    <div className="flex gap-2.5">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", severity.className)} aria-label={severity.label} />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium leading-snug text-foreground">{item.title}</p>
        {item.detail ? <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.detail}</p> : null}
        <p className="mt-0.5 text-xs text-subtle-foreground">
          <time dateTime={item.occurredAt}>{formatRelativeTime(item.occurredAt)}</time>
        </p>
      </div>
    </div>
  );
}

/** Bell with the user's recent activity (syncs, connections, token refreshes); unread = newer than last opened. */
export function NotificationsMenu() {
  const activity = useGetActivityQuery(20, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const seenAt = Number(useStoredValue(SEEN_KEY)) || 0;

  const items = activity.data?.items ?? [];
  const unread = items.filter((i) => new Date(i.occurredAt).getTime() > seenAt).length;

  const markSeen = useCallback((open: boolean) => {
    if (open) writeStored(SEEN_KEY, String(Date.now()));
  }, []);

  return (
    <Popover onOpenChange={markSeen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Notifications" align="end" className="w-[min(calc(100vw-2rem),24rem)] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <p className="text-[13px] font-semibold">Activity</p>
          <Link href="/sync-history" className="text-xs font-medium text-primary hover:underline">
            Sync history
          </Link>
        </div>
        <div className="max-h-[min(70vh,26rem)] overflow-y-auto p-1">
          {activity.isLoading ? (
            <div className="flex justify-center py-8 text-muted-foreground">
              <Spinner label="Loading activity" />
            </div>
          ) : activity.isError ? (
            <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">Activity could not be loaded.</p>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">
              No activity yet. Connections, syncs and token refreshes appear here.
            </p>
          ) : (
            <ul className="flex flex-col">
              {items.map((item) => (
                <li key={item.id} className="rounded-md px-2.5 py-2 hover:bg-muted/50">
                  <ActivityRow item={item} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
