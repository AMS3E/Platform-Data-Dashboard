"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, Lock, MinusCircle, Trash2, XCircle, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, type AlertVariant } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/spinner";
import { ErrorState } from "@/components/ui/states";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { PlatformLabel } from "@/components/platform/platform-logo";
import { AccessModeBadge, AccountStatusBadge } from "@/components/platform/status-badges";
import { formatCalendarDate, formatDateTime, formatRange } from "@/lib/format";
import { navigateToExternal } from "@/lib/navigation";
import { ACCOUNT_TYPE_LABELS } from "@/lib/platforms";
import { errorMessage } from "@/lib/problem";
import { useReconnectMutation } from "@/features/integrations/api/integrations-api";
import { useGetMetricDefinitionsQuery } from "@/features/analytics/api/analytics-api";
import { AnalyticsWorkspace } from "@/features/analytics/components/channel/analytics-workspace";
import { SnapshotRangeNote, newestSavedDay, providesCurrentTotalsOnly } from "@/features/analytics/components/channel/current-totals";
import { useSnapshotReportingDay } from "@/features/analytics/use-snapshot-reporting-day";
import { ContentPerformanceTable } from "@/features/analytics/components/content-performance-table";
import { DateRangeFilter } from "@/features/filters/components/date-range-filter";
import { useDateFilters } from "@/features/analytics/use-date-filters";
import { addDays } from "@/lib/date-range";
import { useGetAccountQuery } from "../api/accounts-api";
import { RemoveAccountDialog } from "./remove-account-dialog";
import { HIDDEN_METRICS } from "@/lib/hidden-metrics";
import { getDisplayTimeZone, platformDayWindow, timeZoneLabel, zonedFormat } from "@/lib/time-zone";
import { platformByCode } from "@/lib/platforms";
import type { MetricDataState, PlatformCode } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { SyncStatusBar } from "./sync-status-bar";

/** How each metric data state is shown in the availability list. */
const AVAILABILITY: Record<MetricDataState, { Icon: LucideIcon; label: string; tone: string }> = {
  AVAILABLE: { Icon: CheckCircle2, label: "Available", tone: "text-success" },
  PENDING: { Icon: Clock, label: "Pending", tone: "text-warning" },
  NO_DATA: { Icon: MinusCircle, label: "No data yet", tone: "text-muted-foreground" },
  PERMISSION_REQUIRED: { Icon: Lock, label: "Permission required", tone: "text-muted-foreground" },
  UNSUPPORTED: { Icon: XCircle, label: "Not provided", tone: "text-muted-foreground" },
  FAILED: { Icon: AlertTriangle, label: "Failed", tone: "text-danger" },
};

function platformDayName(platform: PlatformCode): string {
  return platformByCode(platform).name;
}

/** "3:00 PM to 3:00 PM the next day": when the platform's days start and end in the dashboard zone (today). */
function platformDayHours(platformZone: string, displayZone: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const { start, end } = platformDayWindow(today, platformZone);
  const time = zonedFormat({ hour: "numeric", minute: "2-digit" }, displayZone);
  const sameDay = zonedFormat({ day: "numeric" }, displayZone);
  const next = sameDay.format(new Date(start)) === sameDay.format(new Date(end)) ? "" : " the next day";
  return `${time.format(new Date(start))} to ${time.format(new Date(end))}${next}`;
}

export function AccountDetailView({ accountId }: { accountId: string }) {
  const router = useRouter();
  const detail = useGetAccountQuery(accountId);
  const platform = detail.data?.account.platform;
  const definitions = useGetMetricDefinitionsQuery(platform, { skip: !platform });
  const filters = useDateFilters();
  // TikTok (current totals only): the date presets end on the account's newest saved day while this page is shown.
  useSnapshotReportingDay(detail.data);
  const [reconnect, reconnectState] = useReconnectMutation();
  const [removeOpen, setRemoveOpen] = useState(false);
  const [message, setMessage] = useState<{ variant: AlertVariant; text: string } | null>(null);

  if (detail.isLoading) return <PageSpinner label="Loading account" />;
  if (detail.isError || !detail.data) return <ErrorState error={detail.error} onRetry={detail.refetch} />;

  const { account, connection, capabilities, dataPolicy } = detail.data;
  const snapshot = providesCurrentTotalsOnly(dataPolicy);
  const definitionByCode = new Map((definitions.data?.items ?? []).map((d) => [d.code, d]));


  async function onReconnect() {
    if (!account.connectionId) return;
    try {
      const { authorizationUrl } = await reconnect(account.connectionId).unwrap();
      navigateToExternal(authorizationUrl);
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The reconnection could not be started.") });
    }
  }

  return (
    <>
      <PageHeader
        title={account.displayName}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <PlatformLabel platform={account.platform} /> · {ACCOUNT_TYPE_LABELS[account.accountType]}
            {account.handle ? ` · ${account.handle}` : ""}
          </span>
        }
        actions={
          <>
            {(account.status === "NEEDS_REAUTH" || account.status === "PERMISSION_MISSING") && account.connectionId ? (
              <Button variant="outline" onClick={onReconnect} loading={reconnectState.isLoading}>
                Reconnect
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setRemoveOpen(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
            </Button>
          </>
        }
      />

      <div className="mb-4">
        <SyncStatusBar account={account} status={detail.data.syncStatus} />
      </div>

      <div aria-live="polite" className="mb-4">
        {message ? <Alert variant={message.variant}><AlertDescription>{message.text}</AlertDescription></Alert> : null}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-3 flex items-center gap-3">
              <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} />
              <AccountStatusBadge status={account.status} />
              <AccessModeBadge mode={account.accessMode} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Identifier</dt>
              <dd className="truncate font-mono text-xs" title={account.externalAccountId}>
                {account.externalAccountId}
              </dd>
              <dt className="text-muted-foreground">Your time zone</dt>
              <dd>
                {timeZoneLabel(filters.timezone)}{" "}
                <Link href="/settings?tab=display" className="text-xs text-primary hover:underline">
                  Change
                </Link>
              </dd>
              <dt className="text-muted-foreground">Platform days</dt>
              <dd title="The platform reports each day's values for a day in this time zone; no platform lets an app change it.">
                {account.reportingTimezone === filters.timezone ? (
                  timeZoneLabel(account.reportingTimezone)
                ) : (
                  <>
                    {/* Shown in the user's time zone first; the platform's own zone (which no app can change) below. */}
                    {platformDayHours(account.reportingTimezone, filters.timezone)}, {timeZoneLabel(filters.timezone).split(" (")[0]} time
                    <span className="block text-xs text-muted-foreground">
                      {platformDayName(account.platform)} counts each day in {timeZoneLabel(account.reportingTimezone)} time, the same as in{" "}
                      {platformDayName(account.platform)}&apos;s own reports; no app can change it.
                    </span>
                  </>
                )}
              </dd>
              <dt className="text-muted-foreground">Last sync</dt>
              <dd>{formatDateTime(account.lastSuccessfulSyncAt)}</dd>
              <dt className="text-muted-foreground">Data from</dt>
              <dd>{formatCalendarDate(account.historyAvailableFrom)}</dd>
              <dt className="text-muted-foreground">Connection</dt>
              <dd>{connection ? connection.externalUserName ?? "Authorized" : "Public data (no connection)"}</dd>
            </dl>
            {account.statusReason ? <p className="mt-3 text-xs text-warning">{account.statusReason}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Metric availability</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
              {capabilities.filter((c) => !HIDDEN_METRICS.has(c.metricCode)).map((c) => {
                const meta = AVAILABILITY[c.state] ?? AVAILABILITY.AVAILABLE;
                const { Icon, tone } = meta;
                // A metric waiting for the platform's first report file is not a sync problem: say so, with the time.
                const waitingForReport = c.state === "PENDING" && !!c.expectedBy && !c.latestDate;
                const label = waitingForReport ? `Waiting for ${platformDayName(account.platform)}` : meta.label;
                const expected = c.expectedAt
                  ? `Expected by ${zonedFormat({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(Date.parse(c.expectedAt))} ${timeZoneLabel(getDisplayTimeZone()).split(" (")[0]} time`
                  : c.expectedBy ? `Expected ${formatCalendarDate(c.expectedBy)}` : null;
                const detail =
                  c.state === "AVAILABLE" || c.state === "FAILED"
                    ? [
                        c.firstDate && c.latestDate ? `Stored ${formatRange(c.firstDate, c.latestDate)}` : null,
                        c.state === "FAILED" ? c.reason : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : [c.reason, expected].filter(Boolean).join(" · ");
                return (
                  <li key={c.metricCode} className="flex items-start gap-2">
                    <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", tone)} aria-label={label} />
                    <span className="min-w-0">
                      {definitionByCode.get(c.metricCode)?.displayName ?? c.metricCode}
                      {c.state !== "AVAILABLE" ? <span className={cn("ml-1.5 text-xs", tone)}>{label}</span> : null}
                      {detail ? <span className="block text-xs text-muted-foreground">{detail}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Data policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              {dataPolicy.publicDataRetentionDays !== null
                ? `Public statistics are kept for at most ${dataPolicy.publicDataRetentionDays} days.`
                : "No public-data retention limit applies."}
            </p>
            <p>
              {dataPolicy.maxHistoryDays !== null
                ? dataPolicy.maxHistoryDays <= 1
                  ? "The platform provides current totals only; history starts with the first sync."
                  : dataPolicy.maxHistoryDays < 365
                    ? `The platform provides up to ${dataPolicy.maxHistoryDays} days of history.`
                    : dataPolicy.maxHistoryDays <= 1100
                      ? `The platform provides up to ${Math.round(dataPolicy.maxHistoryDays / 365.25)} years of history.`
                      : `The platform provides history back to ${addDays(filters.today, -dataPolicy.maxHistoryDays).slice(0, 4)}.`
                : "History depends on what the platform provides."}
            </p>
            <p>
              {dataPolicy.derivedMetricsAllowed
                ? "Changes and percentages are calculated by this dashboard."
                : "Calculated changes and percentages are hidden to comply with the platform’s policy."}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mb-6 flex flex-col gap-6">
        <DateRangeFilter
          filters={filters}
          showCompare={false}
          accountIds={[accountId]}
          // TikTok returns current totals only: its own note instead of the one about daily reports and their delays.
          note={snapshot ? <SnapshotRangeNote account={account} capabilities={capabilities} filters={filters} /> : undefined}
        />
      </div>

      <section aria-labelledby="metrics-heading" className="mb-8">
        <h2 id="metrics-heading" className="mb-3 text-sm font-semibold">
          Metrics
        </h2>
        <AnalyticsWorkspace
          account={account}
          definitions={definitions.data?.items ?? []}
          capabilities={capabilities}
          derivedAllowed={dataPolicy.derivedMetricsAllowed}
          currentTotalsOnly={snapshot}
          syncState={detail.data.syncStatus?.state ?? null}
        />
      </section>

      <section aria-labelledby="content-heading">
        <h2 id="content-heading" className="mb-3 text-sm font-semibold">
          Content performance
        </h2>
        <ContentPerformanceTable
          scope={{ accountId: account.id }}
          range={filters.range}
          accounts={[account]}
          publishedIn={snapshot ? { timeZone: account.reportingTimezone } : undefined}
          snapshotThrough={snapshot ? (newestSavedDay(capabilities) ?? undefined) : undefined}
        />
      </section>

      <p className="mt-6 text-sm">
        <Link href="/accounts" className="font-medium text-primary hover:underline">
          Back to accounts
        </Link>
      </p>

      <RemoveAccountDialog
        account={removeOpen ? account : null}
        onClose={() => setRemoveOpen(false)}
        onRemoved={() => router.replace("/accounts")}
      />
    </>
  );
}
