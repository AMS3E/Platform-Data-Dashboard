"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleDashed, ExternalLink, RefreshCw, X, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { useNow } from "@/hooks/use-now";
import type {
  Account,
  AccountSyncStatus,
  DataAvailabilityState,
  DataCategoryAvailability,
  MetricCapability,
  PendingDay,
  SyncState,
} from "@/lib/api-types";
import { formatCalendarDate, formatDateTime, formatDayRange, formatRelativeTime } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { errorCode, errorMessage } from "@/lib/problem";
import { getDisplayTimeZone, platformDayWindow, timeZoneLabel, zonedFormat } from "@/lib/time-zone";
import { useAppDispatch } from "@/store/hooks";
import { baseApi } from "@/store/base-api";
import { providesCurrentTotalsOnly } from "@/features/analytics/components/channel/current-totals";
import { useGetAccountQuery, useRefreshAccountStatisticsMutation, useTriggerSyncMutation } from "../api/accounts-api";

const STATES: Record<SyncState, { label: string; variant: "success" | "warning" | "destructive" | "info" | "secondary" }> = {
  CONNECTED: { label: "Connected", variant: "secondary" },
  IMPORTING: { label: "Importing history", variant: "info" },
  SYNCING: { label: "Syncing", variant: "info" },
  // A successful sync says nothing about how far the platform has published: the analytics line below does.
  UP_TO_DATE: { label: "Synced", variant: "success" },
  DATA_DELAYED: { label: "Data delayed", variant: "warning" },
  SYNC_FAILED: { label: "Sync failed", variant: "destructive" },
  AUTHORIZATION_EXPIRED: { label: "Authorization expired", variant: "destructive" },
};

function StateIcon({ state }: { state: SyncState }) {
  if (state === "SYNCING" || state === "IMPORTING") return <Spinner className="size-3" label="" />;
  if (state === "UP_TO_DATE") return <CheckCircle2 className="size-3" aria-hidden="true" />;
  if (state === "DATA_DELAYED") return <AlertTriangle className="size-3" aria-hidden="true" />;
  if (state === "SYNC_FAILED" || state === "AUTHORIZATION_EXPIRED") return <XCircle className="size-3" aria-hidden="true" />;
  return <CircleDashed className="size-3" aria-hidden="true" />;
}

const ACTIVE: SyncState[] = ["SYNCING", "IMPORTING"];

/** "Nov 14 – 16, 2026", or null when the platform has published every day up to today. */
function pendingDays(status: AccountSyncStatus): string | null {
  const analytics = status.analytics;
  return analytics?.pendingFrom && analytics.pendingTo ? formatDayRange(analytics.pendingFrom, analytics.pendingTo) : null;
}

const CATEGORY_TONE: Record<DataAvailabilityState, string> = {
  NOT_CHECKED: "text-muted-foreground",
  CURRENT: "text-foreground",
  WAITING: "text-foreground",
  DELAYED: "text-warning",
  FAILED: "text-danger",
  NO_DATA: "text-muted-foreground",
};

/** "through Nov 14", "failed", "not asked yet"… for one data category. */
function categoryText(category: DataCategoryAvailability): string {
  switch (category.state) {
    case "NOT_CHECKED":
      return "not asked for yet";
    case "NO_DATA":
      return "no numbers released yet";
    case "FAILED":
      return category.latestAvailableDate ? `through ${formatCalendarDate(category.latestAvailableDate)} · last read failed` : "last read failed";
    case "DELAYED":
      return `through ${formatCalendarDate(category.latestAvailableDate)} · later than usual`;
    default:
      return `through ${formatCalendarDate(category.latestAvailableDate)}`;
  }
}

/** How late the platform has been publishing, as measured for this account (never an assumed delay). */
function lagSentence(status: AccountSyncStatus, platform: string): string {
  const primary = status.categories[0];
  if (!primary) return "";
  if (primary.typicalLagHours != null) {
    return `Lately ${platform} has released each day's analytics about ${Math.round(primary.typicalLagHours)} hours after the day ends (measured on ${primary.lagSamples} days).`;
  }
  return `How late ${platform} releases its daily analytics is still being measured (${primary.lagSamples} of ${primary.minimumLagSamples} days observed), so new days are checked for every hour.`;
}

/**
 * When the next data is due, in the dashboard time zone (Phnom Penh by default): the next daily-analytics day with the
 * moment it ended on the platform's clock plus the delay measured for this account. No delay is assumed: until it has
 * been measured, the line says when the platform was last asked instead of predicting a time. Also the platform day
 * still running and when it ends, and the first impressions file (Google: within 48 hours of the report job). Never a
 * value: only when the platform's data is expected.
 */
function dataSchedule(account: Account, status: AccountSyncStatus, capabilities: MetricCapability[], now: number):
  { days: string[]; impressions: string | null } {
  const zone = getDisplayTimeZone();
  const zoneName = `${timeZoneLabel(zone).split(" (")[0]} time`;
  const when = zonedFormat({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, zone);
  const platform = platformByCode(account.platform).name;
  const analytics = status.analytics;
  const primary = status.categories[0];
  const days = analytics ? pendingDayLines(analytics.pendingDays ?? [], analytics.reportingTimezone,
    primary?.typicalLagHours ?? null, platform, now, (t) => `${when.format(t)} ${zoneName}`) : [];
  const reach = capabilities.find((c) => c.metricCode === "youtube.impressions");
  const impressions = reach && reach.state === "PENDING" && reach.expectedAt
    ? `No file from ${platform} yet · first file expected by ${when.format(Date.parse(reach.expectedAt))} ${zoneName} `
      + `(Google: within 48 hours of the report job); it also brings about 30 days before. Checked every 15 minutes from a day before it is due.`
    : null;
  return { days, impressions };
}

/**
 * One line per pending day, in the dashboard time zone: "Nov 16: not released yet" (with the expected moment once the
 * delay is measured for the channel), "Nov 17: still running for YouTube, ends Wed, Nov 18, 3:00 PM Phnom Penh time",
 * "Nov 18: begins for YouTube Wed, Nov 18, 3:00 PM Phnom Penh time". More than six days not released yet are one line.
 */
function pendingDayLines(days: PendingDay[], platformZone: string, lagHours: number | null, platform: string,
  now: number, at: (time: number) => string): string[] {
  const released = days.filter((d) => d.state === "NOT_RELEASED");
  const lines: string[] = [];
  const notReleased = (day: PendingDay) => {
    if (lagHours == null) return `${formatCalendarDate(day.date)}: not released yet`;
    const expected = platformDayWindow(day.date, platformZone).end + lagHours * 3_600_000;
    return expected > now
      ? `${formatCalendarDate(day.date)}: not released yet, expected by ${at(expected)}`
      : `${formatCalendarDate(day.date)}: not released yet, due since ${at(expected)}`;
  };
  if (released.length > 6) {
    lines.push(`${formatDayRange(released[0]!.date, released[released.length - 1]!.date)}: not released yet (${released.length} days)`);
  } else {
    released.forEach((day) => lines.push(notReleased(day)));
  }
  for (const day of days) {
    if (day.state === "IN_PROGRESS") {
      lines.push(`${formatCalendarDate(day.date)}: still running for ${platform}, ends ${at(Date.parse(day.endsAt))}`);
    } else if (day.state === "NOT_STARTED") {
      lines.push(`${formatCalendarDate(day.date)}: begins for ${platform} ${at(Date.parse(day.startsAt))}`);
    }
  }
  return lines;
}

/** What a finished Sync now did, separately for current statistics and daily analytics. */
function syncResult(
  status: AccountSyncStatus,
  platform: string,
  statisticsLabel: string,
  contentLabel: string,
  currentTotalsOnly: boolean,
): string[] {
  const lines: string[] = [];
  const statistics = status.statistics;
  lines.push(
    statistics.error
      ? `${statisticsLabel} could not be refreshed: ${statistics.error}`
      : `${statisticsLabel} retrieved ${formatDateTime(statistics.lastRetrievedAt)}.`,
  );
  const content = status.contentStatistics;
  if (content) {
    lines.push(
      content.error
        ? `${contentLabel} could not be refreshed: ${content.error}`
        : `${contentLabel} retrieved ${formatDateTime(content.lastRetrievedAt)}.`,
    );
  }
  const analytics = status.analytics;
  if (analytics) {
    if (analytics.error) {
      lines.push(`Daily analytics could not be read: ${analytics.error} It is retried automatically.`);
    } else if (currentTotalsOnly) {
      // TikTok returns current totals only: the daily values are changes the dashboard measures between its syncs.
      lines.push(
        analytics.latestStoredDate
          ? `Daily changes measured up to ${formatCalendarDate(analytics.latestStoredDate)}.`
          : `${platform} returns current totals only; daily changes start the day after the first sync.`,
      );
    } else {
      const pending = pendingDays(status);
      lines.push(
        `Daily analytics checked: ${platform} has released numbers up to ${formatCalendarDate(analytics.latestStoredDate)}` +
          (pending ? `; ${pending} not released yet.` : "."),
      );
    }
  }
  return lines;
}

/**
 * How current an account's data is, with Sync now. Two separate freshness lines: when the current statistics were
 * retrieved, and the newest reporting date of the daily analytics with the days still waiting for the platform (a sync
 * time is never the date of the data). The badge opens the details; while a job runs the status is refreshed every few
 * seconds, and when it finishes every view of synced data reloads and the result of a Sync now is shown.
 */
export function SyncStatusBar({ account, status, linkToManage = false }: { account: Account; status: AccountSyncStatus; linkToManage?: boolean }) {
  const now = useNow();
  const dispatch = useAppDispatch();
  const active = ACTIVE.includes(status.state);
  // Shares the account's cache entry with the page; this subscription only adds faster polling while a job runs.
  const detail = useGetAccountQuery(account.id, { pollingInterval: active ? 3_000 : 60_000, skipPollingIfUnfocused: true });
  const schedule = dataSchedule(account, status, detail.data?.capabilities ?? [], now);
  const [triggerSync, syncRequest] = useTriggerSyncMutation();
  const [refreshStatistics, statisticsRequest] = useRefreshAccountStatisticsMutation();
  const [message, setMessage] = useState<string | null>(null);
  /** Server time at which the requested Sync now was queued; its result shows once a full sync finished after it. */
  const [requestedAt, setRequestedAt] = useState<string | null>(null);
  const previous = useRef(status.state);
  useEffect(() => {
    if (ACTIVE.includes(previous.current) && !ACTIVE.includes(status.state)) {
      dispatch(baseApi.util.invalidateTags(["Analytics", "Metrics", "Content", "Audience", "Activity", "Integration"]));
    }
    previous.current = status.state;
  }, [status.state, dispatch]);

  const meta = STATES[status.state];
  const platform = platformByCode(account.platform).name;
  const statisticsLabel = account.platform === "YOUTUBE" ? "Channel statistics" : "Current statistics";
  const contentLabel = account.platform === "YOUTUBE" ? "Video statistics" : "Content statistics";
  const job = status.activeJob;
  const statistics = status.statistics;
  const content = status.contentStatistics;
  const analytics = status.analytics;
  const pending = pendingDays(status);
  const dayZone = analytics ? timeZoneLabel(analytics.reportingTimezone) : null;
  const finished =
    !!requestedAt && !active && !!status.lastAttemptAt && Date.parse(status.lastAttemptAt) >= Date.parse(requestedAt);

  async function onRefreshStatistics() {
    setMessage(null);
    try {
      await refreshStatistics(account.id).unwrap();
    } catch (error) {
      setMessage(
        errorCode(error as never) === "sync-already-running"
          ? "A sync is already running."
          : errorMessage(error as never, "The statistics refresh could not be started."),
      );
    }
  }

  async function onSync() {
    setMessage(null);
    setRequestedAt(null);
    try {
      const queued = await triggerSync(account.id).unwrap();
      setRequestedAt(queued.createdAt);
    } catch (error) {
      setMessage(
        errorCode(error as never) === "sync-already-running"
          ? "A sync is already running."
          : errorMessage(error as never, "The sync could not be started."),
      );
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40" aria-label={`Sync status: ${meta.label}. Show details`}>
              <Badge variant={meta.variant} className="gap-1">
                <StateIcon state={status.state} /> {meta.label}
              </Badge>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-3 text-xs leading-relaxed">
            <p className="mb-2 text-sm font-semibold text-foreground">{meta.label}</p>
            <p className="mb-2 text-muted-foreground">{status.reason}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">{statisticsLabel} retrieved</dt>
              <dd>{statistics.lastRetrievedAt ? formatDateTime(statistics.lastRetrievedAt) : "Not yet"}</dd>
              {statistics.separate && statistics.nextSyncAt ? (
                <>
                  <dt className="text-muted-foreground">Next statistics refresh</dt>
                  <dd>{formatDateTime(statistics.nextSyncAt)}</dd>
                </>
              ) : null}
              {content ? (
                <>
                  <dt className="text-muted-foreground">{contentLabel} retrieved</dt>
                  <dd>{content.lastRetrievedAt ? formatDateTime(content.lastRetrievedAt) : "Not yet"}</dd>
                  {content.nextSyncAt ? (
                    <>
                      <dt className="text-muted-foreground">Next {contentLabel.toLowerCase()} refresh</dt>
                      <dd>{formatDateTime(content.nextSyncAt)}</dd>
                    </>
                  ) : null}
                </>
              ) : null}
              <dt className="text-muted-foreground">Last successful sync</dt>
              <dd>{status.lastSuccessfulSyncAt ? formatDateTime(status.lastSuccessfulSyncAt) : "Not yet"}</dd>
              {analytics ? (
                <>
                  <dt className="text-muted-foreground">Daily analytics checked</dt>
                  <dd>{analytics.lastCheckedAt ? formatDateTime(analytics.lastCheckedAt) : "Not yet"}</dd>
                  <dt className="text-muted-foreground">Latest reporting date</dt>
                  <dd>{formatCalendarDate(analytics.latestStoredDate)}</dd>
                  {analytics.expectedDate ? (
                    <>
                      <dt className="text-muted-foreground">Expected by now</dt>
                      <dd>{formatCalendarDate(analytics.expectedDate)}</dd>
                    </>
                  ) : null}
                  {analytics.nextSyncAt ? (
                    <>
                      <dt className="text-muted-foreground">Next analytics check</dt>
                      <dd>{formatDateTime(analytics.nextSyncAt)}</dd>
                    </>
                  ) : null}
                </>
              ) : status.nextScheduledSyncAt && !statistics.separate ? (
                <>
                  <dt className="text-muted-foreground">Next automatic sync</dt>
                  <dd>{formatDateTime(status.nextScheduledSyncAt)}</dd>
                </>
              ) : null}
            </dl>
            {schedule.days.length > 0 ? (
              <>
                <p className="mt-3 mb-1 font-medium text-foreground">Pending days, asked for again on every check</p>
                <ul className="flex flex-col gap-0.5">
                  {schedule.days.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            ) : null}
            {status.categories.length > 1 ? (
              <>
                <p className="mt-3 mb-1 font-medium text-foreground">Released by {platform}, per data type</p>
                <ul className="flex flex-col gap-0.5">
                  {status.categories.map((category) => (
                    <li key={category.key} className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{category.label}</span>
                      <span className={CATEGORY_TONE[category.state]}>{categoryText(category)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {analytics ? (
              <p className="mt-2 text-muted-foreground">
                A sync time is not the date of the data: {platform} releases each day&apos;s analytics days later, and its days
                follow {dayZone}. {lagSentence(status, platform)} Days not released yet are asked for again
                automatically and never shown as zero.
              </p>
            ) : null}
            {status.lastWarning ? <p className="mt-2 text-warning">Last sync: {status.lastWarning}</p> : null}
          </PopoverContent>
        </Popover>
        {job && job.status === "QUEUED" && job.waitingFor && job.nextAttemptAt ? (
          // Re-queued by the engine: the platform's rate limit (for Facebook also Meta's usage at 90 %) or daily quota.
          <span aria-live="polite" className="text-warning">
            {job.waitingFor === "RATE_LIMITED" ? `Paused: ${platform}'s rate limit` : `Paused: ${platform}'s daily quota is used up`}
            {" · resumes "}
            <time dateTime={job.nextAttemptAt}>{formatDateTime(job.nextAttemptAt)}</time>
          </span>
        ) : active && job ? (
          <span aria-live="polite">
            {job.jobType === "CHANNEL_STATISTICS"
              ? "Refreshing statistics"
              : job.jobType === "CONTENT_METRICS"
                ? `Refreshing ${contentLabel.toLowerCase()}`
                : job.jobType === "HISTORY_REFRESH" && job.status !== "QUEUED"
                ? "Re-reading older days for revised values"
                : job.status === "QUEUED"
                ? "Waiting to start"
                : `${job.recordsWritten.toLocaleString()} values saved`}
            {job.startedAt ? ` · started ${formatRelativeTime(job.startedAt, now)}` : ""}
          </span>
        ) : null}
        {status.state === "AUTHORIZATION_EXPIRED" ? (
          linkToManage ? (
            <Link href={`/accounts/${account.id}`} className="font-medium text-primary hover:underline">
              Reconnect
            </Link>
          ) : null
        ) : (
          <>
            <Button variant="secondary" size="xs" onClick={onSync} loading={syncRequest.isLoading} disabled={active}>
              <RefreshCw className={active ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {active ? "Syncing…" : "Sync now"}
            </Button>
            {content ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={onRefreshStatistics}
                loading={statisticsRequest.isLoading}
                disabled={active}
                title={`Reads the current ${statisticsLabel.toLowerCase()} and every video's views, likes and comments now, without the daily analytics`}
              >
                Refresh statistics
              </Button>
            ) : null}
          </>
        )}
        {account.platform === "YOUTUBE" ? (
          <a
            href={`https://www.youtube.com/channel/${account.externalAccountId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
            title={`Channel ID ${account.externalAccountId}`}
          >
            Open on YouTube <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        ) : account.platform === "FACEBOOK" ? (
          <a
            href={`https://www.facebook.com/${encodeURIComponent(account.externalAccountId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
            title={`Page ID ${account.externalAccountId}`}
          >
            Open on Facebook <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        ) : null}
        {account.availablePermissions.includes("channel-manager") ? (
          <span title="Signed in by a Google account that manages this channel in YouTube Studio. Impressions need the owner's own sign-in.">
            Manager access
          </span>
        ) : account.accessMode === "AUTHORIZED" && account.platform === "YOUTUBE" ? (
          <span>Owner access</span>
        ) : null}
      </div>

      <dl className="grid grid-cols-1 gap-x-3 gap-y-0.5 text-xs text-muted-foreground sm:grid-cols-[auto_1fr]">
        <dt className="font-medium text-foreground">{statisticsLabel}</dt>
        <dd>
          {statistics.lastRetrievedAt ? (
            <>
              Latest statistics retrieved{" "}
              <time dateTime={statistics.lastRetrievedAt} className="text-foreground">
                {formatDateTime(statistics.lastRetrievedAt)}
              </time>{" "}
              ({formatRelativeTime(statistics.lastRetrievedAt, now)})
            </>
          ) : (
            "Not retrieved yet"
          )}
          {statistics.error ? <span className="text-warning"> · last refresh failed: {statistics.error}</span> : null}
        </dd>
        {content ? (
          <>
            <dt className="font-medium text-foreground">{contentLabel}</dt>
            <dd>
              {content.lastRetrievedAt ? (
                <>
                  Latest statistics retrieved{" "}
                  <time dateTime={content.lastRetrievedAt} className="text-foreground">
                    {formatDateTime(content.lastRetrievedAt)}
                  </time>{" "}
                  ({formatRelativeTime(content.lastRetrievedAt, now)})
                </>
              ) : (
                "Not retrieved yet"
              )}
              {content.error ? <span className="text-warning"> · last refresh failed: {content.error}</span> : null}
            </dd>
          </>
        ) : null}
        {analytics ? (
          <>
            <dt className="font-medium text-foreground">Daily analytics</dt>
            <dd>
              {analytics.latestStoredDate ? (
                <>
                  Latest available reporting date{" "}
                  <span className="text-foreground">{formatCalendarDate(analytics.latestStoredDate)}</span>
                </>
              ) : (
                "No daily data yet"
              )}
              {analytics.lastCheckedAt ? <> · checked {formatRelativeTime(analytics.lastCheckedAt, now)}</> : null}
              {analytics.error ? <span className="text-warning"> · last check failed: {analytics.error}</span> : null}
              {schedule.days.length > 0 ? (
                <ul className="mt-0.5" aria-label="Pending days" title={`${platform} days follow ${dayZone}.`}>
                  {schedule.days.map((line) => (
                    <li key={line} className="text-foreground">{line}</li>
                  ))}
                </ul>
              ) : pending ? (
                <span className="block">{pending}: waiting for {platform} reporting data</span>
              ) : null}
            </dd>
          </>
        ) : null}
        <dt className="font-medium text-foreground">Last successful sync</dt>
        <dd>
          {status.lastSuccessfulSyncAt ? (
            <>
              <time dateTime={status.lastSuccessfulSyncAt} className="text-foreground">
                {formatDateTime(status.lastSuccessfulSyncAt)}
              </time>{" "}
              ({formatRelativeTime(status.lastSuccessfulSyncAt, now)})
            </>
          ) : (
            "Not yet"
          )}
        </dd>
        {schedule.impressions ? (
          <>
            <dt className="font-medium text-foreground">Impressions</dt>
            <dd>{schedule.impressions}</dd>
          </>
        ) : null}
      </dl>

      {finished ? (
        <div role="status" className="flex items-start gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs">
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="font-medium text-foreground">Sync finished</span>
            {syncResult(status, platform, statisticsLabel, contentLabel, providesCurrentTotalsOnly(detail.data?.dataPolicy)).map((line) => (
              <span key={line} className="text-muted-foreground">
                {line}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRequestedAt(null)}
            aria-label="Dismiss the sync result"
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      ) : null}
    </div>
  );
}
