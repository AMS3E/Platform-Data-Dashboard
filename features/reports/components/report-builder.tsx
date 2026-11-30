"use client";

import Link from "next/link";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { FileBarChart, FileSpreadsheet, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { shallowEqual } from "react-redux";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState, ErrorState, NotAvailable } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { accountsApi, useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetComparisonsQuery, useGetMetricDefinitionsQuery } from "@/features/analytics/api/analytics-api";
import { changeView } from "@/features/analytics/comparison";
import { ChangeIndicator } from "@/features/analytics/components/change-indicator";
import { DEFAULT_KPIS, KPI_GROUPS } from "@/features/analytics/components/channel/kpi-preferences";
import { countHistory } from "@/features/analytics/count-history";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import type { AccountDetail, Comparison, MetricCapability, MetricDefinition, PlatformCode } from "@/lib/api-types";
import { RANGE_PRESETS, comparisonRange } from "@/lib/date-range";
import { FLAG_DESCRIPTIONS } from "@/lib/flags";
import { formatMetricValue, formatRange } from "@/lib/format";
import { HIDDEN_METRICS } from "@/lib/hidden-metrics";
import { PLATFORMS, platformByCode } from "@/lib/platforms";
import { nowInDisplayZone } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { downloadXlsx } from "@/lib/xlsx";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { reportsWorkbook } from "../report-workbook";

function notes(c: Comparison): string[] {
  const result: string[] = [];
  const view = changeView(c);
  if (view.kind === "policy") result.push("Change hidden (YouTube policy)");
  else if (view.kind === "unavailable" && c.mode !== "NONE") result.push(view.reason);
  for (const flag of new Set([...c.current.flags, ...(c.previous?.flags ?? [])])) {
    if (flag !== "DERIVED_VALUE_SUPPRESSED") result.push(FLAG_DESCRIPTIONS[flag] ?? flag);
  }
  return result;
}

/**
 * A metric worth offering: the account provides it, it is not waiting for the platform's first report file, and it
 * has had a value other than zero in the last 90 days (the channel page leaves the same metrics out, decisions #49, #51).
 */
function hasData(c: MetricCapability): boolean {
  return c.available && !c.inactive && !(c.state === "PENDING" && !!c.expectedBy && !c.latestDate)
    && !HIDDEN_METRICS.has(c.metricCode);
}

const FAILED = "failed" as const;

/** The chosen accounts' details (with their metric capabilities), loaded and kept while they are chosen. */
function useAccountDetails(ids: string[]): (AccountDetail | typeof FAILED | undefined)[] {
  const dispatch = useAppDispatch();
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const subscriptions = key.split(",").map((id) => dispatch(accountsApi.endpoints.getAccount.initiate(id)));
    return () => subscriptions.forEach((s) => s.unsubscribe());
  }, [dispatch, key]);
  return useAppSelector((state) => ids.map((id) => {
    const entry = accountsApi.endpoints.getAccount.select(id)(state);
    return entry.data ?? (entry.isError ? FAILED : undefined);
  }), shallowEqual);
}

/** The platform's metrics in the channel page's rows (Performance, Engagement, Audience, Content), then the others. */
function metricGroups(platform: PlatformCode, list: MetricDefinition[]): { label: string; items: MetricDefinition[] }[] {
  const byCode = new Map(list.map((d) => [d.code, d]));
  const rows = (KPI_GROUPS[platform] ?? []).map((g) => ({
    label: g.label,
    items: g.codes.map((c) => byCode.get(c)).filter((d): d is MetricDefinition => !!d),
  }));
  const grouped = new Set(rows.flatMap((r) => r.items.map((d) => d.code)));
  const rest = list.filter((d) => !grouped.has(d.code));
  if (rest.length > 0) rows.push({ label: rows.length > 0 ? "More" : "Metrics", items: rest });
  return rows.filter((r) => r.items.length > 0);
}

/** A table of chosen metrics for chosen accounts over the dashboard period; it updates as you choose. Exports as Excel. */
export function ReportBuilder() {
  const filters = useDateFilters();
  const accountsQuery = useGetAccountsQuery({ size: 100 });
  const definitionsQuery = useGetMetricDefinitionsQuery();
  const accounts = (accountsQuery.data?.items ?? []).filter((a) => a.status !== "REMOVED");
  const allDefinitions = (definitionsQuery.data?.items ?? []).filter((d) => d.scope === "ACCOUNT" && !d.dimensionKey && !d.deprecatedOn);
  const definitionByCode = new Map((definitionsQuery.data?.items ?? []).map((d) => [d.code, d]));

  // Nothing chosen yet: a single account is chosen for you; each platform starts with the channel page's cards.
  const [accountChoice, setAccountChoice] = useState<Set<string> | null>(null);
  const [metricChoice, setMetricChoice] = useState<Partial<Record<PlatformCode, string[]>>>({});
  const selectedIds = accountChoice ?? new Set(accounts.length === 1 ? [accounts[0]!.id] : []);
  const chosenAccounts = accounts.filter((a) => selectedIds.has(a.id));
  const details = useAccountDetails(chosenAccounts.map((a) => a.id));
  const detailsLoading = details.some((d) => d === undefined);
  const failedAccounts = chosenAccounts.filter((_, i) => details[i] === FAILED);

  // Offered: metrics at least one chosen account has data for (all of its platform's when its details failed to load).
  const offered = new Set<string>();
  chosenAccounts.forEach((account, i) => {
    const detail = details[i];
    if (detail === FAILED) {
      allDefinitions.filter((d) => d.platform === account.platform && !HIDDEN_METRICS.has(d.code)).forEach((d) => offered.add(d.code));
    }
    else detail?.capabilities.filter(hasData).forEach((c) => offered.add(c.metricCode));
  });
  const platforms = PLATFORMS.map((p) => p.code).filter((code) => chosenAccounts.some((a) => a.platform === code));
  const groupsByPlatform = platforms.map((platform) => ({
    platform,
    groups: metricGroups(platform, allDefinitions.filter((d) => d.platform === platform && offered.has(d.code))),
  }));

  function defaultMetrics(platform: PlatformCode): string[] {
    const available = groupsByPlatform.find((g) => g.platform === platform)?.groups.flatMap((g) => g.items.map((d) => d.code)) ?? [];
    const recommended = (DEFAULT_KPIS[platform] ?? []).filter((c) => available.includes(c));
    return recommended.length >= 4 ? recommended : [...recommended, ...available.filter((c) => !recommended.includes(c))].slice(0, 8);
  }
  const selectedCodes = new Set(platforms.flatMap((p) => metricChoice[p] ?? defaultMetrics(p)));
  // In the order shown on the left; the table keeps it.
  const chosenMetrics = groupsByPlatform
    .flatMap((p) => p.groups.flatMap((g) => g.items))
    .map((d) => d.code)
    .filter((code) => selectedCodes.has(code));

  function setMetrics(platform: PlatformCode, codes: string[], on: boolean) {
    setMetricChoice((m) => {
      const next = new Set(m[platform] ?? defaultMetrics(platform));
      for (const code of codes) {
        if (on) next.add(code);
        else next.delete(code);
      }
      return { ...m, [platform]: [...next] };
    });
  }

  function setAccounts(ids: string[], on: boolean) {
    setAccountChoice((s) => {
      const next = new Set(s ?? selectedIds);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  const args = !detailsLoading && chosenAccounts.length > 0 && chosenMetrics.length > 0
    ? {
        from: filters.range.from,
        to: filters.range.to,
        compare: filters.compare,
        accountIds: chosenAccounts.map((a) => a.id).sort(),
        metrics: [...chosenMetrics].sort(),
      }
    : null;
  const report = useGetComparisonsQuery(args ?? skipToken);
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const metricOrder = new Map(chosenMetrics.map((code, i) => [code, i]));
  // The last table stays while a change loads, without the rows just unticked.
  const rows = (args ? (report.data?.items ?? []) : [])
    .filter((c) => selectedIds.has(c.accountId ?? "") && metricOrder.has(c.metricCode))
    .sort(
      (a, b) =>
        (accountById.get(a.accountId ?? "")?.displayName ?? "").localeCompare(accountById.get(b.accountId ?? "")?.displayName ?? "") ||
        (metricOrder.get(a.metricCode) ?? 0) - (metricOrder.get(b.metricCode) ?? 0),
    );
  const updating = !!args && report.isFetching;

  // A count (subscribers, videos) recorded only from a later day than the previous period: the row says since when
  // the dashboard records it and when the period can be compared, instead of "no snapshot" (decision #63).
  const firstRecorded = new Map<string, string | null>();
  chosenAccounts.forEach((account, i) => {
    const detail = details[i];
    if (detail && detail !== FAILED) detail.capabilities.forEach((c) => firstRecorded.set(`${account.id}|${c.metricCode}`, c.firstDate));
  });
  function rowNotes(c: Comparison): string[] {
    const base = notes(c);
    const account = accountById.get(c.accountId ?? "");
    if (!account || !c.previous || c.previous.value !== null || definitionByCode.get(c.metricCode)?.aggregation !== "LAST") return base;
    const history = countHistory({
      platformName: platformByCode(c.platform).name,
      firstRecorded: firstRecorded.get(`${account.id}|${c.metricCode}`),
      previous: { from: c.previous.from, to: c.previous.to },
      preset: filters.preset,
      compare: filters.compare,
      options: filters.options,
      reportingDay: filters.reportingDay,
      platformZone: account.reportingTimezone,
    });
    if (!history) return base;
    const replaced = new Set([FLAG_DESCRIPTIONS.NO_SNAPSHOT, FLAG_DESCRIPTIONS.PREVIOUS_PERIOD_BEFORE_HISTORY]);
    return [...base.filter((n) => !replaced.has(n)), history.full];
  }

  /** The table as an Excel report: title, accounts and period, the values per account, side by side, a metric guide. */
  function exportExcel() {
    if (!args) return;
    const filterLabel = RANGE_PRESETS.find((p) => p.value === filters.preset)?.label ?? "Custom range";
    const slug = (text: string) => text.toLowerCase().replace(/^@/, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
    const reported = chosenAccounts
      .filter((a) => rows.some((r) => r.accountId === a.id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    // "amsinfotainment-last-1-month-report-2026-10-17-to-2026-11-16.xlsx"; several accounts: "platform-data-…".
    const who = reported.length === 1 ? slug(reported[0]!.handle ?? reported[0]!.displayName) : "platform-data";
    downloadXlsx(`${who}-${slug(filterLabel)}-report-${args.from}-to-${args.to}.xlsx`, reportsWorkbook({
      accounts: reported,
      rows,
      definitions: definitionByCode,
      filterLabel,
      range: { from: args.from, to: args.to },
      previous: comparisonRange({ from: args.from, to: args.to }, args.compare),
      exportedAt: nowInDisplayZone(),
      notes: rowNotes,
    }));
  }

  const accountGroups = PLATFORMS.map((p) => ({ platform: p.code, items: accounts.filter((a) => a.platform === p.code) })).filter((g) => g.items.length > 0);
  const allAccountsChosen = accounts.length > 0 && accounts.every((a) => selectedIds.has(a.id));
  const publicOnly = chosenAccounts.some((a) => a.accessMode !== "AUTHORIZED");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" description="Pick accounts and metrics; the table updates as you choose. Export it as an Excel report." />
      <DateRangeFilter filters={filters} />

      {accountsQuery.isLoading || definitionsQuery.isLoading ? (
        <Skeleton className="h-72" />
      ) : accountsQuery.isError ? (
        <ErrorState error={accountsQuery.error} onRetry={accountsQuery.refetch} />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<FileBarChart />}
          title="No accounts to report on"
          description="Connect an account first; reports use the data stored for your accounts."
          action={
            <Link href="/platforms" className={buttonVariants({ size: "sm" })}>
              Connect a platform
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <Card className="flex flex-col gap-5 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
            <fieldset className="relative flex flex-col gap-3">
              <legend className="mb-2 text-sm font-semibold">1. Accounts</legend>
              {accounts.length > 1 ? (
                <button
                  type="button"
                  className="absolute right-1.5 top-0 text-xs text-primary hover:underline"
                  onClick={() => setAccounts(accounts.map((a) => a.id), !allAccountsChosen)}
                  aria-label={allAccountsChosen ? "Clear all accounts" : "Select all accounts"}
                >
                  {allAccountsChosen ? "Clear" : "All"}
                </button>
              ) : null}
              {accountGroups.map((g) => (
                <div key={g.platform} className="flex flex-col gap-1.5">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <PlatformLogo platform={g.platform} decorative className="h-3.5 w-3.5" /> {platformByCode(g.platform).name}
                  </p>
                  {g.items.map((a) => (
                    <label key={a.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 text-[13px] hover:bg-muted">
                      <Checkbox checked={selectedIds.has(a.id)} onCheckedChange={(checked) => setAccounts([a.id], checked === true)} />
                      <AccountAvatar src={a.avatarUrl} name={a.displayName} platform={a.platform} size="sm" />
                      <span className="min-w-0 flex-1 truncate">{a.displayName}</span>
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>

            <fieldset className="flex flex-col gap-3" disabled={chosenAccounts.length === 0}>
              <legend className="mb-2 text-sm font-semibold">2. Metrics</legend>
              {chosenAccounts.length === 0 ? (
                <p className="text-xs text-muted-foreground">Choose at least one account to see its metrics.</p>
              ) : detailsLoading ? (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-6" />)}
                </div>
              ) : (
                <>
                  {groupsByPlatform.map(({ platform, groups }) => (
                    <div key={platform} className="flex flex-col gap-3">
                      {platforms.length > 1 ? (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <PlatformLogo platform={platform} decorative className="h-3.5 w-3.5" /> {platformByCode(platform).name}
                        </p>
                      ) : null}
                      {groups.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No metrics with data for the chosen accounts yet.</p>
                      ) : null}
                      {groups.map((group) => {
                        const codes = group.items.map((d) => d.code);
                        const allOn = codes.every((c) => selectedCodes.has(c));
                        return (
                          <div key={group.label} className="flex flex-col gap-0.5">
                            <div className="flex items-center justify-between gap-2 px-1.5">
                              <span className="text-xs font-medium text-muted-foreground">{group.label}</span>
                              <button
                                type="button"
                                className="text-xs text-primary hover:underline"
                                onClick={() => setMetrics(platform, codes, !allOn)}
                                aria-label={`${allOn ? "Clear" : "Select all"} ${group.label} metrics`}
                              >
                                {allOn ? "Clear" : "All"}
                              </button>
                            </div>
                            {group.items.map((d) => (
                              <label
                                key={d.code}
                                className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 text-[13px] hover:bg-muted"
                                title={d.description}
                              >
                                <Checkbox
                                  checked={selectedCodes.has(d.code)}
                                  onCheckedChange={(checked) => setMetrics(platform, [d.code], checked === true)}
                                />
                                <span className="min-w-0 flex-1 truncate">{d.displayName}</span>
                              </label>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  {failedAccounts.length > 0 ? (
                    <p className="text-xs text-warning">
                      Could not check which metrics {failedAccounts.map((a) => a.displayName).join(", ")} has data for; all of its
                      platform&apos;s metrics are listed.
                    </p>
                  ) : null}
                  <p className="text-xs text-subtle-foreground">
                    Only metrics with data are listed; others appear by themselves once they have values.
                    {publicOnly ? " Public channels offer public numbers only; connect a channel for its analytics." : null}
                  </p>
                </>
              )}
            </fieldset>

            <p className="border-t border-border pt-4 text-xs text-muted-foreground">
              3. Period: {formatRange(filters.range.from, filters.range.to)} (change it in Date range above).
            </p>
          </Card>

          <Card className="flex min-w-0 flex-col gap-4 p-4">
            <SectionHeader
              title="Report"
              description={
                args ? (
                  <span className="flex items-center gap-2">
                    {formatRange(args.from, args.to)} · {args.accountIds.length} {args.accountIds.length === 1 ? "account" : "accounts"} ·{" "}
                    {args.metrics.length} {args.metrics.length === 1 ? "metric" : "metrics"}
                    {updating ? (
                      <span className="inline-flex items-center gap-1 text-subtle-foreground">
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Updating
                      </span>
                    ) : null}
                  </span>
                ) : (
                  "The table appears here as you choose."
                )
              }
              actions={
                <Button variant="secondary" size="sm" onClick={exportExcel} disabled={!args || rows.length === 0 || updating}>
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" /> Export Excel
                </Button>
              }
            />
            {chosenAccounts.length === 0 ? (
              <EmptyState compact icon={<FileBarChart />} title="Choose an account" description="Tick at least one account on the left." />
            ) : detailsLoading ? (
              <Skeleton className="h-64" />
            ) : chosenMetrics.length === 0 ? (
              <EmptyState compact icon={<FileBarChart />} title="Choose a metric" description="Tick at least one metric on the left." />
            ) : report.isError ? (
              <ErrorState error={report.error} onRetry={report.refetch} />
            ) : rows.length === 0 && updating ? (
              <Skeleton className="h-64" />
            ) : rows.length === 0 ? (
              <EmptyState compact title="No values" description="The chosen metrics are not provided for the chosen accounts." />
            ) : (
              <TableContainer className={cn("transition-opacity", updating && "opacity-60")}>
                <Table className="min-w-[720px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead>Metric</TableHead>
                      <TableHead className="text-right">Current</TableHead>
                      <TableHead className="text-right">Previous</TableHead>
                      <TableHead className="text-right">Change</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((c) => {
                      const account = accountById.get(c.accountId ?? "");
                      const shownNotes = rowNotes(c);
                      return (
                        <TableRow key={`${c.accountId}-${c.metricCode}`}>
                          <TableCell>
                            <span className="flex items-center gap-2">
                              <PlatformLogo platform={c.platform} decorative className="h-3.5 w-3.5" />
                              <span className="max-w-48 truncate">{account?.displayName ?? c.accountName}</span>
                            </span>
                          </TableCell>
                          <TableCell>{definitionByCode.get(c.metricCode)?.displayName ?? c.metricName}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {c.current.value === null ? <NotAvailable reason={shownNotes[0] ?? "No data for this period."} /> : formatMetricValue(c.current.value, c.unit)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {c.previous?.value === null || c.previous?.value === undefined ? "—" : formatMetricValue(c.previous.value, c.unit)}
                          </TableCell>
                          <TableCell className="text-right">
                            <ChangeIndicator comparison={c} />
                          </TableCell>
                          <TableCell className="max-w-64 text-xs text-subtle-foreground">
                            <span className="line-clamp-2" title={shownNotes.join("\n")}>
                              {shownNotes.join(" · ")}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
