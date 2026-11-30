"use client";

import Link from "next/link";
import { Activity } from "lucide-react";
import { ActivityRow } from "@/components/layout/notifications-menu";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetActivityQuery } from "@/features/analytics/api/analytics-api";

export function RecentActivity() {
  const activity = useGetActivityQuery(20);
  const items = (activity.data?.items ?? []).slice(0, 8);
  return (
    <Card className="flex flex-col gap-4 p-4">
      <SectionHeader
        title="Recent activity"
        actions={
          <Link href="/sync-history" className="text-xs font-medium text-primary hover:underline">
            Sync history
          </Link>
        }
      />
      {activity.isError ? (
        <ErrorState error={activity.error} onRetry={activity.refetch} />
      ) : activity.isLoading ? (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading activity">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState compact icon={<Activity />} title="No activity yet" description="Connections, syncs and token refreshes appear here." />
      ) : (
        <ol className="relative flex flex-col gap-4 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-border">
          {items.map((item) => (
            <li key={item.id} className="relative [&_svg]:relative [&_svg]:rounded-full [&_svg]:bg-surface">
              <ActivityRow item={item} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
