"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlatformLogo } from "@/components/platform/platform-logo";
import type { MetricSeries } from "@/lib/api-types";
import { EM_DASH, formatMetricValue, formatPercentChange } from "@/lib/format";
import { countAccounts, platformBySlug } from "@/lib/platforms";
import { Select } from "@/components/ui/form-controls";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetConnectionsQuery } from "@/features/integrations/api/integrations-api";
import { useGetComparisonsQuery, useGetMetricDefinitionsQuery, useGetOverviewQuery, useGetTrendsQuery } from "../api/analytics-api";
import { awaiting } from "@/lib/query-state";
import { useDateFilters } from "../use-date-filters";
import { AccountPicker } from "./account-picker";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { useLocalToday } from "@/hooks/use-local-today";
import { useReportingDayOverride } from "../use-snapshot-reporting-day";
import { CurrentTotalsNote, NoTotalsBeforeFirstSave } from "./channel/current-totals";
import { PublishedByAccount } from "./channel/published-in-period";
import { PlatformAccountsTable } from "./platform-accounts-table";
import { TrendChart } from "./trend-chart";
import { DEFAULT_KPIS } from "./channel/kpi-preferences";
import { accountLabel } from "@/lib/account-label";

const TREND_METRICS = 4;
/** Sign-in filter value for accounts tracked without the owner's sign-in. */
const PUBLIC_GROUP = "public";

/** One platform: its accounts, then charts and a comparison for the accounts chosen in the picker. */
export function PlatformAnalyticsView({ slug }: { slug: string }) {
  const meta = platformBySlug(slug);
  // TikTok reports current totals only: while its page is shown the presets end on today in UTC (its day), so the
  // accounts' newest totals are in the range (decisions #92, #93).
  const utcToday = useLocalToday("UTC");
  const currentTotals = !!meta?.currentTotalsOnly;
  useReportingDayOverride(currentTotals ? `platform:${meta!.code}` : null, currentTotals ? utcToday : null);
  const filters = useDateFilters();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() ?? "/analytics";
  const skip = !meta;

  function updateParams(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }
  function setSelectedAccounts(ids: string[]) {
    updateParams({ accounts: ids.length > 0 ? ids.join(",") : null });
  }
  const code = meta?.code;
  const { from, to } = filters.range;

  const overview = useGetOverviewQuery({ from, to, compare: filters.compare, platforms: code ? [code] : [] }, { skip });
  const definitions = useGetMetricDefinitionsQuery(code, { skip });
  const accounts = useGetAccountsQuery({ platform: code ? [code] : [], size: 100 }, { skip });
  const connections = useGetConnectionsQuery({ platform: code ? [code] : [] }, { skip });
  const platformAccounts = accounts.data?.items ?? [];

  // Sign-in filter in the URL (?signin=<connection id> or "public"): one Google account's channels, or the
  // channels tracked without sign-in. Shown only when there is more than one group to choose from.
  const signIns = (connections.data?.items ?? []).filter(
    (c) => c.status !== "DISCONNECTED" && platformAccounts.some((a) => a.connectionId === c.id),
  );
  const hasPublic = platformAccounts.some((a) => a.connectionId === null);
  const signInGroups = signIns.length + (hasPublic ? 1 : 0);
  const signInParam = searchParams?.get("signin") ?? "";
  const signIn = signInParam === PUBLIC_GROUP && hasPublic ? PUBLIC_GROUP : signIns.some((c) => c.id === signInParam) ? signInParam : "";
  const accountList = !signIn
    ? platformAccounts
    : platformAccounts.filter((a) => (signIn === PUBLIC_GROUP ? a.connectionId === null : a.connectionId === signIn));

  // Selection lives in the URL (?accounts=id1,id2); empty = all accounts shown.
  const known = new Set(accountList.map((a) => a.id));
  const selected = (searchParams?.get("accounts") ?? "").split(",").filter((id) => known.has(id));
  const chosenIds = selected.length > 0 ? selected : accountList.map((a) => a.id);

  const comparisons = useGetComparisonsQuery(
    { from, to, compare: filters.compare, platforms: code ? [code] : [], accountIds: chosenIds },
    { skip: skip || chosenIds.length === 0 },
  );
  // The charts: the platform's primary metrics (as on a channel page), limited to what the chosen accounts have
  // (signed-in metrics only when one of them is signed in), then other metrics in catalogue order.
  const signedIn = accountList.some((a) => chosenIds.includes(a.id) && a.accessMode === "AUTHORIZED");
  const usable = (definitions.data?.items ?? []).filter(
    (d) => d.scope === "ACCOUNT" && !d.dimensionKey && !d.deprecatedOn && (d.accessRequirement === "PUBLIC" || signedIn),
  );
  const preferred = (code ? (DEFAULT_KPIS[code] ?? []) : []).flatMap((c) => usable.filter((d) => d.code === c));
  const trendDefinitions = [...preferred, ...usable.filter((d) => !preferred.includes(d))].slice(0, TREND_METRICS);
  const trends = useGetTrendsQuery(
    {
      from,
      to,
      metrics: trendDefinitions.map((d) => d.code),
      accountIds: chosenIds,
      granularity: filters.granularity,
    },
    { skip: skip || chosenIds.length === 0 || trendDefinitions.length === 0 },
  );

  if (!meta) {
    return (
      <EmptyState
        title="Unknown platform"
        action={
          <Link href="/analytics" className="font-medium text-primary hover:underline">
            Back to analytics
          </Link>
        }
      />
    );
  }

  const definitionMap = new Map((definitions.data?.items ?? []).map((d) => [d.code, d]));
  const accountNames = new Map(accountList.map((a) => [a.id, accountLabel(a, accountList)]));
  const kpis = overview.data?.platforms.find((p) => p.platform === meta.code)?.kpis ?? [];
  const label = (s: MetricSeries) =>
    [s.accountId ? accountNames.get(s.accountId) ?? "Account" : null, s.dimensionValue].filter(Boolean).join(" · ") ||
    meta.name;
  const nouns = meta.accountNounPlural;
  // Current-totals platforms (TikTok): the first day any account saved totals. A period that ended before it has no
  // totals to chart or compare; its published videos are listed instead.
  const firstSaved = currentTotals
    ? (platformAccounts.map((a) => a.historyAvailableFrom).filter((d): d is string => !!d).sort()[0] ?? null)
    : null;
  const beforeTotals = !!firstSaved && to < firstSaved;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted-foreground">
        <Link href="/analytics" className="hover:underline">
          Analytics
        </Link>{" "}
        / <span className="text-foreground">{meta.name}</span>
      </nav>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <PlatformLogo platform={meta.code} decorative className="h-6 w-6" />
            {meta.name} analytics
          </span>
        }
        description={`Metrics as defined by ${meta.name}.`}
      />
      <div className="mb-6">
        <DateRangeFilter
          filters={filters}
          note={
            currentTotals ? (
              <CurrentTotalsNote
                platform={meta.name}
                first={firstSaved}
                latest={filters.reportingDay}
                rangeFrom={from}
              />
            ) : undefined
          }
        />
      </div>

      {overview.isLoading || accounts.isLoading ? (
        <CardGridSkeleton count={4} />
      ) : overview.isError ? (
        <ErrorState error={overview.error} onRetry={overview.refetch} />
      ) : platformAccounts.length === 0 ? (
        <EmptyState
          title={`No ${meta.name} ${nouns} yet`}
          action={
            <Link href="/platforms" className="font-medium text-primary hover:underline">
              Connect {meta.name}
            </Link>
          }
        />
      ) : (
        <>
          {signInGroups > 1 ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <label htmlFor="signin-filter" className="text-[13px] font-medium">
                {meta.signInNoun.charAt(0).toUpperCase() + meta.signInNoun.slice(1)}
              </label>
              <Select
                id="signin-filter"
                value={signIn}
                onChange={(e) => updateParams({ signin: e.target.value || null, accounts: null })}
                className="h-8 w-64 text-[13px]"
              >
                <option value="">All {meta.signInNoun}s</option>
                {signIns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.externalUserName ?? meta.signInNoun} ({countAccounts(meta, c.accountCount)})
                  </option>
                ))}
                {hasPublic ? <option value={PUBLIC_GROUP}>Tracked without sign-in (public)</option> : null}
              </Select>
            </div>
          ) : null}
          <section aria-labelledby="accounts-heading" className="mb-8">
            <h2 id="accounts-heading" className="mb-3 text-sm font-semibold capitalize">
              {nouns} · {accountList.length}
            </h2>
            <PlatformAccountsTable platform={meta.code} accounts={accountList} kpis={kpis} definitions={definitionMap} updating={awaiting(overview)} />
          </section>

          {accountList.length > 1 ? (
            // With a single account there is nothing to choose: the charts always show that account.
            <div className="mb-6 rounded-lg border border-border bg-surface p-4">
              <AccountPicker
                accounts={accountList}
                selected={selected}
                noun={meta.accountNoun}
                onChange={setSelectedAccounts}
              />
            </div>
          ) : null}

          {currentTotals ? (
            <PublishedByAccount
              platform={meta.code}
              platformName={meta.name}
              accounts={accountList.filter((a) => chosenIds.includes(a.id))}
              names={accountNames}
              range={filters.range}
              latestDay={filters.latestDay}
            />
          ) : null}

          {beforeTotals ? (
            <NoTotalsBeforeFirstSave platformName={meta.name} first={firstSaved!} latest={filters.reportingDay} />
          ) : (
            <>
              <section aria-labelledby="trends-heading" className="mb-8">
                <h2 id="trends-heading" className="mb-3 text-sm font-semibold">
                  Trends
                </h2>
                {trends.isLoading || trends.isFetching ? (
                  <Skeleton className="h-72" />
                ) : trends.isError ? (
                  <ErrorState error={trends.error} onRetry={trends.refetch} />
                ) : (
                  <div className="grid gap-6 xl:grid-cols-2">
                    {trendDefinitions.map((definition) => (
                      <div key={definition.code} className="rounded-lg border border-border bg-surface p-4">
                        <TrendChart
                          title={definition.displayName}
                          unit={definition.unit}
                          series={(trends.data?.series ?? []).filter((s) => s.metricCode === definition.code)}
                          seriesLabel={label}
                          annotations={(trends.data?.annotations ?? []).filter((a) => a.platform === meta.code)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
    
              <section aria-labelledby="comparison-heading">
                <h2 id="comparison-heading" className="mb-3 text-sm font-semibold">
                  Comparison
                </h2>
                {comparisons.isLoading || comparisons.isFetching ? (
                  <Skeleton className="h-48" />
                ) : comparisons.isError ? (
                  <ErrorState error={comparisons.error} onRetry={comparisons.refetch} />
                ) : (comparisons.data?.items.length ?? 0) === 0 ? (
                  <EmptyState title="No comparisons for this period" />
                ) : (
                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="capitalize">{meta.accountNoun}</TableHead>
                          <TableHead>Metric</TableHead>
                          <TableHead className="text-right">Current</TableHead>
                          <TableHead className="text-right">Previous</TableHead>
                          <TableHead className="text-right">Change</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {comparisons.data!.items.map((c) => (
                          <TableRow key={`${c.accountId}-${c.metricCode}`}>
                            <TableCell>
                              {c.accountId ? (
                                <Link href={`/analytics/${meta.slug}/${c.accountId}`} className="hover:underline">
                                  {accountNames.get(c.accountId) ?? "Account"}
                                </Link>
                              ) : (
                                `All ${nouns}`
                              )}
                            </TableCell>
                            <TableCell>{definitionMap.get(c.metricCode)?.displayName ?? c.metricCode}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatMetricValue(c.current.value, c.unit)}</TableCell>
                            <TableCell className="text-right tabular-nums">{c.previous ? formatMetricValue(c.previous.value, c.unit) : EM_DASH}</TableCell>
                            <TableCell className="text-right tabular-nums" title={c.changeSuppressedReason ?? undefined}>
                              {c.percentChange === null && c.absoluteChange === null
                                ? c.platform === "YOUTUBE" && c.changeSuppressedReason
                                  ? "Not shown (YouTube policy)"
                                  : EM_DASH
                                : formatPercentChange(c.percentChange)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </section>
            </>
          )}
        </>
      )}
    </>
  );
}
