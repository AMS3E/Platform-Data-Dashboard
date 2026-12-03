"use client";

import Link from "next/link";
import { Plug, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetComparisonsQuery, useGetMetricDefinitionsQuery, useGetTrendsQuery } from "@/features/analytics/api/analytics-api";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { useGetIntegrationsQuery } from "@/features/integrations/api/integrations-api";
import type { Account, PlatformCode } from "@/lib/api-types";
import { PLATFORMS, platformByCode } from "@/lib/platforms";
import { useAppSelector } from "@/store/hooks";
import { cardMetricCodes, PLATFORM_CARDS } from "../card-config";
import { AccountStatusTable } from "./account-status-table";
import { CrossPlatformChart } from "./cross-platform-chart";
import { PlatformDistribution } from "./platform-distribution";
import { PlatformSummaryCard, PlatformSummaryCardSkeleton } from "./platform-summary-card";
import { RecentActivity } from "./recent-activity";
import { TopContent } from "./top-content";

/** Default account for a platform card: a healthy, owner-authorized account first. */
function rank(account: Account): number {
  return (account.status === "ACTIVE" ? 0 : 2) + (account.accessMode === "AUTHORIZED" ? 0 : 1);
}

export function OverviewView() {
  const user = useAppSelector((s) => s.auth.user);
  const filters = useDateFilters();
  const { range, compare } = filters;
  const accountsQuery = useGetAccountsQuery({ size: 100 });
  const integrations = useGetIntegrationsQuery();
  const definitionsQuery = useGetMetricDefinitionsQuery();
  const [chosen, setChosen] = useState<Partial<Record<PlatformCode, string>>>({});

  const accounts = useMemo(() => (accountsQuery.data?.items ?? []).filter((a) => a.status !== "REMOVED"), [accountsQuery.data]);
  const byPlatform = useMemo(() => {
    const map = new Map<PlatformCode, Account[]>();
    for (const a of [...accounts].sort((x, y) => rank(x) - rank(y) || x.displayName.localeCompare(y.displayName))) {
      map.set(a.platform, [...(map.get(a.platform) ?? []), a]);
    }
    return map;
  }, [accounts]);
  const selected = PLATFORMS.map((p) => {
    const list = byPlatform.get(p.code) ?? [];
    return list.find((a) => a.id === chosen[p.code]) ?? list[0];
  }).filter((a): a is Account => !!a);

  const definitions = useMemo(
    () => new Map((definitionsQuery.data?.items ?? []).map((d) => [d.code, d])),
    [definitionsQuery.data],
  );
  // Platforms that report current totals only (TikTok) are read up to their newest saved day while the range runs up
  // to now (decision #93); the other platforms up to the newest day they have all completed.
  const current = selected.filter((a) => platformByCode(a.platform).currentTotalsOnly);
  const others = selected.filter((a) => !platformByCode(a.platform).currentTotalsOnly);
  const currentTo = filters.snapshotThrough ?? range.to;
  const comparisons = useGetComparisonsQuery(
    {
      from: range.from,
      to: range.to,
      compare,
      metrics: [...new Set(others.flatMap((a) => cardMetricCodes(a.platform)))],
      accountIds: others.map((a) => a.id),
    },
    { skip: others.length === 0 },
  );
  const currentComparisons = useGetComparisonsQuery(
    {
      from: range.from,
      to: currentTo,
      compare,
      metrics: [...new Set(current.flatMap((a) => cardMetricCodes(a.platform)))],
      accountIds: current.map((a) => a.id),
    },
    { skip: current.length === 0 },
  );
  const trends = useGetTrendsQuery(
    {
      from: range.from,
      to: range.to,
      metrics: [...new Set(others.map((a) => PLATFORM_CARDS[a.platform].main.code))],
      accountIds: others.map((a) => a.id),
      granularity: filters.granularity,
    },
    { skip: others.length === 0 },
  );
  const currentTrends = useGetTrendsQuery(
    {
      from: range.from,
      to: currentTo,
      metrics: [...new Set(current.map((a) => PLATFORM_CARDS[a.platform].main.code))],
      accountIds: current.map((a) => a.id),
      granularity: filters.granularity,
    },
    { skip: current.length === 0 },
  );

  const firstName = user?.displayName?.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Overview"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{firstName ? `Welcome back, ${firstName}.` : "Welcome back."}</span>
          </span>
        }
        actions={
          <Link href="/platforms" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Plug className="h-3.5 w-3.5" aria-hidden="true" /> Connect platform
          </Link>
        }
      />
      <DateRangeFilter filters={filters} />

      {accountsQuery.isError ? <ErrorState error={accountsQuery.error} onRetry={accountsQuery.refetch} /> : null}
      {comparisons.isError || currentComparisons.isError ? (
        <ErrorState
          title="Some figures could not be loaded"
          error={comparisons.error ?? currentComparisons.error}
          onRetry={() => {
            comparisons.refetch();
            currentComparisons.refetch();
          }}
        />
      ) : null}

      <section aria-label="Platforms" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {accountsQuery.isLoading
          ? PLATFORMS.map((p) => <PlatformSummaryCardSkeleton key={p.code} />)
          : PLATFORMS.map((p) => {
              const account = selected.find((a) => a.platform === p.code);
              const snapshot = !!p.currentTotalsOnly;
              const cardComparisons = snapshot ? currentComparisons : comparisons;
              const cardTrends = snapshot ? currentTrends : trends;
              return (
                <PlatformSummaryCard
                  key={p.code}
                  platform={p.code}
                  integration={integrations.data?.items.find((i) => i.platform === p.code)}
                  accounts={byPlatform.get(p.code) ?? []}
                  account={account}
                  onSelectAccount={(id) => setChosen((c) => ({ ...c, [p.code]: id }))}
                  comparisons={(cardComparisons.currentData?.items ?? []).filter((c) => account && c.accountId === account.id)}
                  definitions={definitions}
                  series={cardTrends.currentData?.series.find(
                    (s) => account && s.accountId === account.id && s.metricCode === PLATFORM_CARDS[p.code].main.code,
                  )}
                  loading={!!account && (cardComparisons.isLoading || cardComparisons.isFetching)}
                  through={snapshot && currentTo !== range.to ? currentTo : undefined}
                />
              );
            })}
      </section>

      {!accountsQuery.isLoading && accounts.length === 0 && !accountsQuery.isError ? (
        <EmptyState
          icon={<Sparkles />}
          title="Bring your platforms together"
          description="Connect YouTube, Facebook Pages, TikTok or Google Analytics 4. Account owners sign in on the platform itself; this dashboard never asks for platform passwords."
          action={
            <Link href="/platforms" className={buttonVariants({ size: "sm" })}>
              Connect your first platform
            </Link>
          }
        />
      ) : null}

      {accounts.length > 0 ? (
        <>
          <div className="grid gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <CrossPlatformChart accounts={accounts} range={range} />
            </div>
            <PlatformDistribution accounts={accounts} range={range} compare={compare} />
          </div>
          <TopContent accounts={accounts} range={range} snapshotThrough={filters.snapshotThrough} />
          <div className="grid gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <AccountStatusTable accounts={accounts} />
            </div>
            <RecentActivity />
          </div>
        </>
      ) : (
        <RecentActivity />
      )}
    </div>
  );
}
