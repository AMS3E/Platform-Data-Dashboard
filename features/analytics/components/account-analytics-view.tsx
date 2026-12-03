"use client";

import Link from "next/link";
import { Check, ChevronsUpDown, Settings2 } from "lucide-react";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { AccessModeBadge, AccountStatusBadge } from "@/components/platform/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SectionHeader } from "@/components/ui/section-header";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { useGetAccountQuery, useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import type { Account, PlatformCode } from "@/lib/api-types";
import { platformBySlug, type PlatformMeta } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { useGetMetricDefinitionsQuery } from "../api/analytics-api";
import { useDateFilters } from "../use-date-filters";
import { ContentPerformanceTable } from "./content-performance-table";
import { AnalyticsWorkspace } from "./channel/analytics-workspace";
import { SnapshotRangeNote, newestSavedDay, providesCurrentTotalsOnly } from "./channel/current-totals";
import { useGa4ReportingDay, useSnapshotReportingDay } from "../use-snapshot-reporting-day";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { PlatformPanels } from "./platform-panels";
import { accountLabel } from "@/lib/account-label";
import { useNow } from "@/hooks/use-now";
import { formatCalendarDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import type { Connection } from "@/lib/api-types";
import { SyncStatusBar } from "@/features/accounts/components/sync-status-bar";
import { comparisonRange } from "@/lib/date-range";
import { Ga4ReportNav } from "@/features/ga4-reports/components/report-nav";
import { Ga4RealtimeView } from "@/features/ga4-reports/components/realtime";
import { Ga4SnapshotReport } from "@/features/ga4-reports/components/snapshot-report";
import { Ga4ViewReport } from "@/features/ga4-reports/components/view-report";
import { Ga4RealtimePages } from "@/features/ga4-reports/components/realtime-pages";
import { Ga4DataNotice } from "@/features/ga4-reports/components/data-notice";
import { SNAPSHOT_REPORT, ga4Report, ga4ReportHref } from "@/features/ga4-reports/report-registry";

const CONTENT_HEADINGS: Record<PlatformCode, { title: string; description: string }> = {
  YOUTUBE: { title: "Top videos", description: "Latest public counts per video, with the recorded views trend." },
  FACEBOOK: { title: "Top posts", description: "Views, reactions, comments and shares per post (latest recorded values)." },
  TIKTOK: {
    title: "Videos",
    description: "Public videos published in the selected period (or all), with their lifetime views, likes, comments and shares as of the latest sync.",
  },
  GOOGLE_ANALYTICS: { title: "Top pages", description: "Views and active users over the last 28 days of the period." },
};

/** Switch between the accounts of the same platform without leaving the page. */
function AccountSwitcher({ meta, current, accounts, report }: { meta: PlatformMeta; current: Account; accounts: Account[]; report: string }) {
  if (accounts.length < 2) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm">
          <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" /> Switch {meta.accountNoun}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label={`Switch ${meta.accountNoun}`} align="start" className="max-h-80 w-72">
        {accounts.map((a) => (
          <DropdownMenuItem key={a.id} asChild className={cn("gap-2.5", a.id === current.id && "bg-muted")}>
            <Link
              href={meta.code === "GOOGLE_ANALYTICS" ? ga4ReportHref(a.id, report) : `/analytics/${meta.slug}/${a.id}`}
              aria-current={a.id === current.id ? "page" : undefined}>
              <AccountAvatar src={a.avatarUrl} name={a.displayName} platform={a.platform} size="sm" />
              <span className="min-w-0 flex-1 truncate">{accountLabel(a, accounts)}</span>
              {a.id === current.id ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : null}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The sign-in behind the account: connected (and until when, in Google's Testing mode) or needing a reconnect. */
function ConnectionBadge({ connection }: { connection: Connection | null }) {
  const now = useNow();
  if (!connection) return null;
  if (connection.status !== "ACTIVE") {
    return <Badge variant="destructive">Reconnect needed</Badge>;
  }
  const ends = connection.authorizationExpiresAt ? new Date(connection.authorizationExpiresAt).getTime() : null;
  const soon = ends !== null && ends - now < 2 * 86_400_000;
  return (
    <Badge variant={soon ? "warning" : "success"} title={connection.externalUserName ? `Signed in as ${connection.externalUserName}` : undefined}>
      Connected{ends !== null ? ` · until ${formatCalendarDate(connection.authorizationExpiresAt!.slice(0, 10))}` : ""}
    </Badge>
  );
}

/**
 * Analytics of ONE account: performance overview, chart or table, insights, panels and content. A Google Analytics 4
 * property shows them as its Reports snapshot inside the GA4 report hub (reporting sidebar), with its other reports
 * (`report`, e.g. "realtime") on their own addresses.
 */
export function AccountAnalyticsView({ slug, accountId, report = SNAPSHOT_REPORT }: { slug: string; accountId: string; report?: string }) {
  const meta = platformBySlug(slug);
  const filters = useDateFilters();
  const detail = useGetAccountQuery(accountId, { skip: !meta });
  const definitions = useGetMetricDefinitionsQuery(meta?.code, { skip: !meta });
  const siblings = useGetAccountsQuery({ platform: meta ? [meta.code] : [], size: 100 }, { skip: !meta });
  // TikTok (current totals only): the date presets end on the account's newest saved day while this page is shown.
  useSnapshotReportingDay(detail.data);
  // GA4: presets end on the property's yesterday (its own time zone), as in Google Analytics.
  useGa4ReportingDay(detail.data);

  const back = (
    <Link href={meta ? `/analytics/${meta.slug}` : "/analytics"} className={buttonVariants({ variant: "secondary", size: "sm" })}>
      Back to {meta ? meta.name : "analytics"}
    </Link>
  );

  if (!meta) return <EmptyState title="Unknown platform" action={back} />;
  if (detail.isLoading) return <CardGridSkeleton count={4} />;
  if (detail.isError || !detail.data) {
    return detail.error && "status" in detail.error && detail.error.status === 404 ? (
      <EmptyState title="Account not found" description="It may have been removed." action={back} />
    ) : (
      <ErrorState error={detail.error} onRetry={detail.refetch} />
    );
  }

  const { account, capabilities, connection, dataPolicy } = detail.data;
  if (account.platform !== meta.code) {
    return <EmptyState title="Account not found" description={`This account is not a ${meta.name} account.`} action={back} />;
  }
  const accounts = (siblings.data?.items ?? []).filter((a) => a.status !== "REMOVED");
  const heading = CONTENT_HEADINGS[account.platform];
  // TikTok returns current totals only: the same analytics as the other platforms, built from the totals saved each day.
  const snapshot = providesCurrentTotalsOnly(dataPolicy);
  const ga4 = account.platform === "GOOGLE_ANALYTICS";
  const ga4Entry = ga4 ? ga4Report(report) : undefined;
  const subReport = ga4Entry && ga4Entry.id !== SNAPSHOT_REPORT ? ga4Entry : undefined;
  const previous = filters.compare === "NONE" ? null : comparisonRange(filters.range, filters.compare);

  const periodReport = (
    <>
      <DateRangeFilter
        filters={filters}
        accountIds={[account.id]}
        note={snapshot ? <SnapshotRangeNote account={account} capabilities={capabilities} filters={filters} /> : undefined}
      />

      {account.accessMode === "PUBLIC" ? (
        <Alert variant="info">
          <AlertTitle>Public data only</AlertTitle>
          <AlertDescription>
            This {meta.accountNoun} is tracked with public statistics. Watch time, engaged views, traffic sources and audience
            need the owner to connect it on Connected Platforms. Public data is kept for at most 30 days.
          </AlertDescription>
        </Alert>
      ) : null}

      {definitions.isLoading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <AnalyticsWorkspace
          account={account}
          definitions={definitions.data?.items ?? []}
          capabilities={capabilities}
          derivedAllowed={dataPolicy.derivedMetricsAllowed}
          currentTotalsOnly={snapshot}
          syncState={detail.data.syncStatus?.state ?? null}
        />
      )}

      <PlatformPanels account={account} range={filters.range} />

      <section aria-labelledby="content-heading" className="flex flex-col gap-3">
        <SectionHeader id="content-heading" title={heading.title} description={heading.description} />
        <ContentPerformanceTable
          key={account.id}
          scope={{ accountId: account.id }}
          range={filters.range}
          accounts={accounts.length ? accounts : [account]}
          showTypeFilter={account.platform !== "GOOGLE_ANALYTICS"}
          publishedIn={snapshot ? { timeZone: account.reportingTimezone } : undefined}
          snapshotThrough={snapshot ? (newestSavedDay(capabilities) ?? undefined) : undefined}
        />
      </section>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link href="/analytics" className="hover:text-foreground hover:underline">
            Analytics
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/analytics/${meta.slug}`} className="hover:text-foreground hover:underline">
            {meta.name}
          </Link>
          <span aria-hidden="true">/</span>
          {subReport ? (
            <>
              <Link href={ga4ReportHref(account.id, SNAPSHOT_REPORT)} className="truncate hover:text-foreground hover:underline">
                {account.displayName}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="truncate text-foreground" aria-current="page">
                {subReport.title}
              </span>
            </>
          ) : (
            <span className="truncate text-foreground" aria-current="page">
              {account.displayName}
            </span>
          )}
        </nav>
        <PageHeader
          title={
            <span className="flex items-center gap-3">
              <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} size="lg" withPlatform />
              <span className="min-w-0 truncate">{account.displayName}</span>
            </span>
          }
          description={
            <span className="flex flex-wrap items-center gap-2">
              {account.handle ? <span>{account.handle}</span> : null}
              <AccessModeBadge mode={account.accessMode} />
              <AccountStatusBadge status={account.status} />
              <ConnectionBadge connection={connection} />
            </span>
          }
          actions={
            <>
              <AccountSwitcher meta={meta} current={account} accounts={accounts} report={ga4Entry?.id ?? SNAPSHOT_REPORT} />
              <Link href={`/accounts/${account.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" /> Manage {meta.accountNoun}
              </Link>
            </>
          }
        />
        <SyncStatusBar account={account} status={detail.data.syncStatus} linkToManage />
      </div>

      {ga4Entry ? (
        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
          <Ga4ReportNav accountId={account.id} current={ga4Entry.id} />
          <div className="flex min-w-0 flex-col gap-6">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-foreground">{ga4Entry.title}</h2>
              <p className="text-[13px] text-muted-foreground">{ga4Entry.description}</p>
            </div>
            {/* Why the reports are empty when Google Analytics itself has no data (no users at all, or stopped). */}
            <Ga4DataNotice account={account} range={ga4Entry.usesDateRange ? filters.range : null} />
            {ga4Entry.view === "snapshot" ? (
              // Reports snapshot in Google Analytics' layout, read live (the stored history stays on Manage property).
              <>
                <DateRangeFilter filters={filters} accountIds={[account.id]} />
                <Ga4SnapshotReport account={account} range={filters.range} previous={previous} />
              </>
            ) : ga4Entry.view === "realtime" ? (
              <Ga4RealtimeView account={account} />
            ) : ga4Entry.view === "realtime-pages" ? (
              <Ga4RealtimePages account={account} />
            ) : (
              <>
                <DateRangeFilter filters={filters} accountIds={[account.id]} />
                {/* key: the same view under another menu entry starts fresh (breakdown, filters, page). */}
                <Ga4ViewReport key={ga4Entry.id} account={account} view={ga4Entry.view} range={filters.range} previous={previous} />
              </>
            )}
          </div>
        </div>
      ) : (
        periodReport
      )}
    </div>
  );
}
