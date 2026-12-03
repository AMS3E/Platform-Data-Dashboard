"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { accountLabel } from "@/lib/account-label";
import type { PlatformCode } from "@/lib/api-types";
import { platformByCode } from "@/lib/platforms";
import { useDateFilters } from "../use-date-filters";
import { ContentPerformanceTable } from "./content-performance-table";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";

/** Every video, post and page across the user's accounts, or one platform / one account. */
export function ContentView() {
  const params = useSearchParams();
  const filters = useDateFilters();
  const accountsQuery = useGetAccountsQuery({ size: 100 });
  const accounts = (accountsQuery.data?.items ?? []).filter((a) => a.status !== "REMOVED");
  const platforms = [...new Set(accounts.map((a) => a.platform))];
  const [platform, setPlatform] = useState<"ALL" | PlatformCode>("ALL");
  const [accountId, setAccountId] = useState<string>(params?.get("account") ?? "");
  const initialQuery = params?.get("q") ?? "";

  const platformAccounts = platform === "ALL" ? accounts : accounts.filter((a) => a.platform === platform);
  const account = platformAccounts.find((a) => a.id === accountId);
  const scope = account ? { accountId: account.id } : { platform: platform === "ALL" ? undefined : platform };
  // TikTok keeps no history: its tab lists the videos published in the period, with their newest counts (as on a TikTok
  // account's page), so a period in the past still has its own videos and values.
  const tiktok = (account?.platform ?? platform) === "TIKTOK";
  const tiktokZone = (account ?? platformAccounts[0])?.reportingTimezone ?? "UTC";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Content Performance"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Videos, posts and pages with their latest recorded values and, for signed-in YouTube channels, YouTube Analytics per video.</span>
          </span>
        }
      />
      <DateRangeFilter filters={filters} showCompare={false} />
      {accountsQuery.isLoading ? (
        <Skeleton className="h-64" />
      ) : accountsQuery.isError ? (
        <ErrorState error={accountsQuery.error} onRetry={accountsQuery.refetch} />
      ) : accounts.length === 0 ? (
        <EmptyState
          title="No accounts yet"
          description="Content appears once an account is connected and synchronised."
          action={
            <Link href="/platforms" className={buttonVariants({ size: "sm" })}>
              Connect a platform
            </Link>
          }
        />
      ) : (
        <Card className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              label="Platform"
              value={platform}
              onChange={(v) => {
                setPlatform(v);
                setAccountId("");
              }}
              options={[{ value: "ALL" as const, label: "All platforms" }, ...platforms.map((p) => ({ value: p, label: platformByCode(p).name }))]}
            />
            <Select aria-label="Account" value={account?.id ?? ""} onChange={(e) => setAccountId(e.target.value)} className="h-8 w-60 text-[13px]">
              <option value="">{platform === "ALL" ? "All accounts" : `All ${platformByCode(platform).name} accounts`}</option>
              {platformAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {accountLabel(a, accounts)}
                  {platform === "ALL" ? ` (${platformByCode(a.platform).name})` : ""}
                </option>
              ))}
            </Select>
          </div>
          <ContentPerformanceTable
            key={`${account?.id ?? platform}-${initialQuery}`}
            scope={scope}
            range={filters.range}
            accounts={accounts}
            initialQuery={initialQuery}
            snapshotThrough={tiktok ? filters.latestDay : filters.snapshotThrough}
            publishedIn={tiktok ? { timeZone: tiktokZone } : undefined}
          />
        </Card>
      )}
    </div>
  );
}
