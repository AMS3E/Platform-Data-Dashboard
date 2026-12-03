"use client";

import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { PlatformLogo } from "@/components/platform/platform-logo";
import type { Account } from "@/lib/api-types";
import { countAccounts, PLATFORMS } from "@/lib/platforms";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetMetricDefinitionsQuery, useGetOverviewQuery } from "../api/analytics-api";
import { awaiting } from "@/lib/query-state";
import { useDateFilters } from "../use-date-filters";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { PlatformAccountsTable } from "./platform-accounts-table";

/** Analytics → platforms → accounts: each platform lists its accounts; each account opens its own analytics. */
export function AnalyticsOverviewView() {
  const filters = useDateFilters();
  const overview = useGetOverviewQuery({ from: filters.range.from, to: filters.range.to, compare: filters.compare });
  const definitions = useGetMetricDefinitionsQuery();
  const accounts = useGetAccountsQuery({ size: 100 });
  const definitionMap = new Map((definitions.data?.items ?? []).map((d) => [d.code, d]));

  const accountsByPlatform = new Map<string, Account[]>();
  for (const account of accounts.data?.items ?? []) {
    const list = accountsByPlatform.get(account.platform) ?? [];
    list.push(account);
    accountsByPlatform.set(account.platform, list);
  }
  const platforms = PLATFORMS.filter((p) => (accountsByPlatform.get(p.code)?.length ?? 0) > 0);

  const loading = overview.isLoading || accounts.isLoading;
  const error = overview.isError ? overview : accounts.isError ? accounts : null;

  return (
    <>
      <PageHeader title="Analytics" description="Your platforms and their accounts for the selected period." />
      <div className="mb-4">
        <DateRangeFilter filters={filters} />
      </div>
      <Alert variant="info" className="mb-6">
        <AlertDescription>
          Each platform is shown separately. Their metrics are defined differently (for example a YouTube view, a Facebook
          view and a GA4 page view are counted in different ways), so they are never added together.
        </AlertDescription>
      </Alert>
      {loading ? (
        <CardGridSkeleton count={4} />
      ) : error ? (
        <ErrorState error={error.error} onRetry={error.refetch} />
      ) : platforms.length === 0 ? (
        <EmptyState
          title="No analytics yet"
          description="Connect a platform and add accounts to see analytics here."
          action={
            <Link href="/platforms" className="font-medium text-primary hover:underline">
              Go to connected platforms
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-10">
          {platforms.map((meta) => {
            const list = accountsByPlatform.get(meta.code) ?? [];
            const kpis = overview.data?.platforms.find((p) => p.platform === meta.code)?.kpis ?? [];
            return (
              <section key={meta.code} aria-labelledby={`platform-${meta.slug}`} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id={`platform-${meta.slug}`} className="flex items-center gap-2 text-sm font-semibold">
                    <PlatformLogo platform={meta.code} decorative className="h-5 w-5" />
                    {meta.name}
                    <span className="text-sm font-normal text-muted-foreground">
                      · {countAccounts(meta, list.length)}
                    </span>
                  </h2>
                  <Link href={`/analytics/${meta.slug}`} className="text-sm font-medium text-primary hover:underline">
                    {meta.name} analytics →
                  </Link>
                </div>
                <PlatformAccountsTable platform={meta.code} accounts={list} kpis={kpis} definitions={definitionMap} updating={awaiting(overview)} />
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
