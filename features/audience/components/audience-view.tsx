"use client";

import Link from "next/link";
import { UsersRound } from "lucide-react";
import { useState } from "react";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAccountsQuery, useGetAudienceQuery } from "@/features/accounts/api/accounts-api";
import { BreakdownPanel } from "@/features/analytics/components/breakdown-panel";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { accountLabel } from "@/lib/account-label";
import type { Account } from "@/lib/api-types";
import { platformByCode } from "@/lib/platforms";

/** Platforms whose official APIs provide audience breakdowns that this dashboard queries. */
function audienceCapable(account: Account): boolean {
  return account.platform === "GOOGLE_ANALYTICS" || (account.platform === "YOUTUBE" && account.accessMode === "AUTHORIZED");
}

const DESCRIPTIONS: Record<string, string> = {
  country: "Where your audience is located.",
  city: "Cities with the most views (YouTube lists only its top cities).",
  device: "Which devices they use.",
  operating_system: "Which operating systems they watch on.",
  content_type: "Views of Shorts, regular videos and live streams.",
  playback_location: "Where the videos were played.",
  subscribed_status: "Views from subscribers and from everyone else.",
  age_gender: "Share of viewers by age group and gender, as reported by YouTube.",
};

/** Facebook breakdowns are the Page's followers (Page Insights), not viewers of a period. */
const FACEBOOK_DESCRIPTIONS: Record<string, string> = {
  country: "Where the Page's followers are, by country.",
  city: "Where the Page's followers are, by city.",
};

/** Live audience breakdowns (countries, cities, devices, content types, age and gender…) for one account and the period. */
export function AudienceView() {
  const filters = useDateFilters();
  const accountsQuery = useGetAccountsQuery({ size: 100 });
  const accounts = (accountsQuery.data?.items ?? []).filter((a) => a.status !== "REMOVED");
  const ordered = [...accounts].sort((a, b) => Number(audienceCapable(b)) - Number(audienceCapable(a)) || a.displayName.localeCompare(b.displayName));
  const [chosenId, setChosenId] = useState("");
  const account = ordered.find((a) => a.id === chosenId) ?? ordered[0];
  const audience = useGetAudienceQuery(
    { accountId: account?.id ?? "", from: filters.range.from, to: filters.range.to },
    { skip: !account },
  );
  const breakdowns = (audience.data?.breakdowns ?? []).filter((b) => b.key !== "traffic_source");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Audience"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Who your audience is, queried live from the platform for the exact period.</span>
          </span>
        }
        actions={
          account ? (
            <Select aria-label="Account" value={account.id} onChange={(e) => setChosenId(e.target.value)} className="h-8 w-full max-w-md text-[13px] sm:w-auto sm:min-w-72">
              {ordered.map((a) => (
                <option key={a.id} value={a.id}>
                  {accountLabel(a, accounts)} ({platformByCode(a.platform).name}){audienceCapable(a) ? "" : " · not available"}
                </option>
              ))}
            </Select>
          ) : null
        }
      />
      <DateRangeFilter filters={filters} showCompare={false} />

      {accountsQuery.isLoading ? (
        <Skeleton className="h-64" />
      ) : accountsQuery.isError ? (
        <ErrorState error={accountsQuery.error} onRetry={accountsQuery.refetch} />
      ) : !account ? (
        <EmptyState
          icon={<UsersRound />}
          title="No accounts yet"
          description="Audience breakdowns are available for signed-in YouTube channels and Google Analytics 4 properties."
          action={
            <Link href="/platforms" className={buttonVariants({ size: "sm" })}>
              Connect a platform
            </Link>
          }
        />
      ) : (
        <>
          <Card className="flex flex-wrap items-center gap-3 p-4">
            <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} size="lg" withPlatform />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{account.displayName}</p>
              <p className="text-xs text-muted-foreground">
                {platformByCode(account.platform).name}
                {account.platform === "GOOGLE_ANALYTICS"
                  ? " · active users"
                  : account.platform === "YOUTUBE"
                    ? " · views and viewer share"
                    : account.platform === "FACEBOOK"
                      ? " · followers by place (Meta no longer provides age or gender for Pages)"
                      : ""}
              </p>
            </div>
            <p className="max-w-md text-xs text-subtle-foreground">
              Breakdowns are requested from the platform when you open this page and kept for an hour. They are not stored.
            </p>
          </Card>

          {audience.isError ? (
            <ErrorState error={audience.error} onRetry={audience.refetch} />
          ) : audience.isLoading || audience.isFetching ? (
            <div className="grid gap-3 lg:grid-cols-2" role="status" aria-label="Loading audience">
              <Skeleton className="h-64" />
              <Skeleton className="h-64" />
            </div>
          ) : audience.data && !audience.data.available ? (
            <EmptyState icon={<UsersRound />} title="Audience data is not available for this account" description={audience.data.unavailableReason ?? undefined} />
          ) : breakdowns.length === 0 ? (
            <EmptyState icon={<UsersRound />} title="No audience data for this period" description="Try a longer period in the top bar." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {breakdowns.map((b) => (
                <BreakdownPanel
                  key={b.key}
                  title={b.title}
                  description={account.platform === "FACEBOOK" ? FACEBOOK_DESCRIPTIONS[b.key] : DESCRIPTIONS[b.key]}
                  metricLabel={b.metricLabel}
                  rows={b.rows}
                  unit={b.unit}
                  limit={b.key === "age_gender" ? 14 : 10}
                  footnote={
                    account.platform === "FACEBOOK"
                      ? "Followers on the newest day Facebook reports, not limited to the selected period; shares are of the places shown."
                      : b.unit === "PERCENT"
                        ? "Percentages are the platform's own shares of viewers (signed-in viewers only)."
                        : `${b.metricLabel} for the selected period, as reported by the platform.`
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
