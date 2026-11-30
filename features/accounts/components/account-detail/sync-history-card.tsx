"use client";

import Link from "next/link";
import { ChevronRight, KeyRound, RotateCcw } from "lucide-react";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { SyncStatusBadge } from "@/components/platform/status-badges";
import { syncApi, useGetSyncJobQuery } from "@/features/sync/api/sync-api";
import { useNow } from "@/hooks/use-now";
import { jobDays, jobTypeLabel } from "@/features/sync/job-labels";
import type { Account, PageResponse, SyncJob } from "@/lib/api-types";
import { EM_DASH, formatDateTime, formatInteger, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DetailCard } from "./detail-card";
import { jobDuration, jobSummary, syncGuidance } from "./sync-guidance";

const LOG_ENTRIES_SHOWN = 25;

export interface HistoryActions {
  onRetry: () => void;
  /** A sync is already queued or running (or the account cannot sync): Retry is disabled. */
  retryDisabled: boolean;
  onReconnect: () => void;
  reconnecting: boolean;
}

interface JobsResult {
  data?: PageResponse<SyncJob>;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => void;
}

function dataPeriod(job: SyncJob): string {
  const days = jobDays(job);
  if (days) return days.asked;
  return job.jobType === "CHANNEL_STATISTICS" || job.jobType === "CONTENT_METRICS" ? "Current statistics" : EM_DASH;
}

/** The account's synchronizations, newest first; each expands to what happened, what to do and the technical log. */
export function SyncHistoryCard({
  account,
  jobs,
  onShowMore,
  actions,
}: {
  account: Account;
  jobs: JobsResult;
  onShowMore: () => void;
  actions: HistoryActions;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const items = jobs.data?.items ?? [];
  const total = jobs.data?.page.totalElements ?? 0;
  // Retry only where retrying can help (not when the newest failure needs a reconnect or an administrator).
  const latestFailed = items[0]?.status === "FAILED" && syncGuidance(items[0])?.action === "retry";
  const toggle = (id: string) => setExpanded(expanded === id ? null : id);

  return (
    <DetailCard
      title="Sync history"
      action={
        <div className="flex items-center gap-2">
          {latestFailed ? (
            <Button size="xs" variant="secondary" onClick={actions.onRetry} disabled={actions.retryDisabled}>
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> Retry
            </Button>
          ) : null}
          <Link href={`/sync-history?account=${account.id}`} className="text-xs font-medium text-primary hover:underline">
            View all history
          </Link>
        </div>
      }
    >
      {jobs.isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading sync history">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : jobs.isError ? (
        <ErrorState error={jobs.error as never} onRetry={jobs.refetch} title="Sync history could not be loaded" />
      ) : items.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">No syncs yet. The first one starts shortly after an account is added.</p>
      ) : (
        <>
          {/* Tablet and desktop: a table. */}
          <div className="hidden overflow-hidden rounded-md border border-border md:block">
            <table className="w-full table-fixed text-[13px]" aria-label={`Latest syncs of ${account.displayName}`}>
              <thead className="border-b border-border bg-muted/40 text-left text-xs text-subtle-foreground">
                <tr>
                  <th scope="col" className="w-[24%] px-3 py-2 font-medium">Type</th>
                  <th scope="col" className="w-[20%] px-3 py-2 font-medium">Date and time</th>
                  <th scope="col" className="w-[13%] px-3 py-2 font-medium">Status</th>
                  <th scope="col" className="w-[17%] px-3 py-2 font-medium">Data period</th>
                  <th scope="col" className="w-[9%] px-3 py-2 font-medium">Duration</th>
                  <th scope="col" className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((job) => {
                  const open = expanded === job.id;
                  return (
                    <Fragment key={job.id}>
                      <tr className={cn("align-top", open && "bg-muted/30")}>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`job-details-${job.id}`}
                            onClick={() => toggle(job.id)}
                            className="-mx-1 flex max-w-full items-start gap-1 rounded px-1 text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            <ChevronRight className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden="true" />
                            <span className="min-w-0">{jobTypeLabel(job.jobType)}</span>
                          </button>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{formatDateTime(job.startedAt ?? job.createdAt)}</td>
                        <td className="px-3 py-2">
                          <SyncStatusBadge status={job.status} />
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{dataPeriod(job)}</td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">{jobDuration(job) ?? EM_DASH}</td>
                        <td className={cn("px-3 py-2", job.status === "FAILED" ? "text-danger" : "text-muted-foreground")}>
                          <span className="line-clamp-2">{jobSummary(job)}</span>
                        </td>
                      </tr>
                      {open ? (
                        <tr id={`job-details-${job.id}`} className="bg-muted/30">
                          <td colSpan={6} className="px-3 pb-3 pt-0">
                            <JobDetails job={job} actions={actions} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Phones: a list. */}
          <ol className="flex flex-col divide-y divide-border rounded-md border border-border md:hidden" aria-label={`Latest syncs of ${account.displayName}`}>
            {items.map((job) => {
              const open = expanded === job.id;
              return (
                <li key={job.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`job-card-${job.id}`}
                    onClick={() => toggle(job.id)}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
                  >
                    <ChevronRight className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden="true" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[13px] font-medium">{jobTypeLabel(job.jobType)}</span>
                        <SyncStatusBadge status={job.status} />
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(job.startedAt ?? job.createdAt)} · {dataPeriod(job)}
                        {jobDuration(job) ? ` · ${jobDuration(job)}` : ""}
                      </span>
                      <span className={cn("text-xs", job.status === "FAILED" ? "text-danger" : "text-muted-foreground")}>{jobSummary(job)}</span>
                    </span>
                  </button>
                  {open ? (
                    <div id={`job-card-${job.id}`} className="px-3 pb-3">
                      <JobDetails job={job} actions={actions} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>

          {total > items.length && items.length < 100 ? (
            <Button variant="ghost" size="sm" className="self-start" onClick={onShowMore}>
              Show more ({formatInteger(total - items.length)} older)
            </Button>
          ) : null}
        </>
      )}
    </DetailCard>
  );
}

/** What happened, what to do about it, and (collapsed) the technical details with the step log. */
function JobDetails({ job, actions }: { job: SyncJob; actions: HistoryActions }) {
  const guidance = syncGuidance(job);
  const days = jobDays(job);
  // The step log loads when "Technical details" opens (not before: it is written as the job ends).
  const [technicalOpen, setTechnicalOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2 pt-1 text-[13px]">
      {guidance ? (
        <div
          className={cn(
            "rounded-md border px-3 py-2",
            job.status === "FAILED" ? "border-danger/30 bg-danger-soft" : job.status === "PARTIAL" || guidance.action === "wait" ? "border-warning/30 bg-warning-soft" : "border-border bg-surface",
          )}
        >
          <p className="font-medium">{guidance.title}</p>
          <p className="text-muted-foreground">{guidance.detail}</p>
          {guidance.action === "reconnect" ? (
            <Button size="xs" className="mt-2" onClick={actions.onReconnect} loading={actions.reconnecting}>
              {actions.reconnecting ? null : <KeyRound className="h-3 w-3" aria-hidden="true" />} Reconnect
            </Button>
          ) : guidance.action === "retry" ? (
            <Button size="xs" variant="secondary" className="mt-2" onClick={actions.onRetry} disabled={actions.retryDisabled}>
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> Retry sync
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-muted-foreground">
          {job.status === "SUCCEEDED"
            ? `Finished: ${formatInteger(job.recordsWritten)} values stored with ${formatInteger(job.apiCalls)} API call${job.apiCalls === 1 ? "" : "s"}.`
            : jobSummary(job)}
          {days?.returned ? ` ${days.returned}.` : ""}
        </p>
      )}

      <details className="group rounded-md border border-border bg-surface" onToggle={(event) => setTechnicalOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer select-none px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          Technical details
        </summary>
        <div className="flex flex-col gap-2 border-t border-border px-3 py-2 text-xs">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {job.errorCode ? (
              <>
                <dt className="text-muted-foreground">Error code</dt>
                <dd className="font-mono">{job.errorCode}</dd>
              </>
            ) : null}
            {job.errorMessage ? (
              <>
                <dt className="text-muted-foreground">Message</dt>
                <dd className="wrap-break-word">{job.errorMessage}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Attempts</dt>
            <dd>
              {job.attempt > 0 ? `Retried ${job.attempt} time${job.attempt === 1 ? "" : "s"}` : "First attempt"} (at most {job.maxAttempts})
            </dd>
            <dt className="text-muted-foreground">API calls · values</dt>
            <dd>
              {formatInteger(job.apiCalls)} · {formatInteger(job.recordsWritten)}
            </dd>
            {days ? (
              <>
                <dt className="text-muted-foreground">Days returned</dt>
                <dd>{days.returned ?? "Not finished yet"}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Started · finished</dt>
            <dd>
              {formatDateTime(job.startedAt)} · {formatDateTime(job.finishedAt)}
            </dd>
            <dt className="text-muted-foreground">Job</dt>
            <dd className="break-all font-mono">{job.id}</dd>
          </dl>
          {technicalOpen ? <JobLog job={job} /> : null}
        </div>
      </details>
    </div>
  );
}

const JUST_FINISHED_MS = 60_000;

/**
 * Fetched fresh each time it is shown; polled while the job is queued or running, and for a minute after it ends
 * while the log is still empty (the entries are written right after the job's status).
 */
function JobLog({ job }: { job: SyncJob }) {
  const now = useNow();
  const cached = syncApi.endpoints.getSyncJob.useQueryState(job.id);
  const active = job.status === "QUEUED" || job.status === "RUNNING";
  const justFinished = !!job.finishedAt && now - Date.parse(job.finishedAt) < JUST_FINISHED_MS;
  const waitingForLog = justFinished && cached.data?.logs.length === 0;
  const detail = useGetSyncJobQuery(job.id, {
    refetchOnMountOrArgChange: true,
    pollingInterval: active || waitingForLog ? 3_000 : 0,
    skipPollingIfUnfocused: true,
  });
  if (detail.isLoading) return <Skeleton className="h-12" />;
  if (detail.isError || !detail.data) return <ErrorState error={detail.error} onRetry={detail.refetch} title="The step log could not be loaded" />;
  const { logs } = detail.data;
  const shown = logs.slice(-LOG_ENTRIES_SHOWN);
  if (shown.length === 0) return <p className="text-muted-foreground">No log entries.</p>;
  return (
    <ol className="flex flex-col gap-1" aria-label="Step log">
      {logs.length > shown.length ? <li className="text-subtle-foreground">{logs.length - shown.length} earlier entries in Sync history</li> : null}
      {shown.map((log, index) => (
        <li key={`${log.occurredAt}-${index}`} className="flex gap-2">
          <span className={cn("w-10 shrink-0 font-medium", log.level === "ERROR" ? "text-danger" : log.level === "WARN" ? "text-warning" : "text-muted-foreground")}>
            {log.level}
          </span>
          <span className="min-w-0 wrap-break-word">
            {humanize(log.event)}
            {log.httpStatus ? ` · HTTP ${log.httpStatus}` : ""}
            {log.durationMs !== null ? ` · ${formatInteger(log.durationMs)} ms` : ""}
            {log.message ? <span className="block text-muted-foreground">{log.message}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
