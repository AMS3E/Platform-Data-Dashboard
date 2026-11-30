"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form-controls";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SyncStatusBadge } from "@/components/platform/status-badges";
import type { AccountScope, SyncJob, SyncStatus } from "@/lib/api-types";
import { EM_DASH, formatCalendarDate, formatDateTime, formatInteger, humanize } from "@/lib/format";
import { platformName } from "@/lib/platforms";
import { jobDays, jobTypeLabel } from "../job-labels";
import { hasPermission } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetSyncJobQuery, useGetSyncJobsQuery } from "../api/sync-api";

const STATUSES: SyncStatus[] = ["QUEUED", "RUNNING", "SUCCEEDED", "PARTIAL", "FAILED", "CANCELLED"];

function JobDetail({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const detail = useGetSyncJobQuery(jobId);
  return (
    <Card className="mt-6" aria-live="polite">
      <CardHeader>
        <CardTitle>Job details</CardTitle>
        <CardAction className="self-center">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {detail.isLoading ? (
          <Skeleton className="h-32" />
        ) : detail.isError || !detail.data ? (
          <ErrorState error={detail.error} onRetry={detail.refetch} />
        ) : (
          <>
            <dl className="mb-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Type</dt>
                <dd>{jobTypeLabel(detail.data.job.jobType)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Days asked for</dt>
                <dd>
                  {detail.data.job.rangeStart
                    ? `${formatCalendarDate(detail.data.job.rangeStart)} – ${formatCalendarDate(detail.data.job.rangeEnd)}`
                    : EM_DASH}
                </dd>
              </div>
              {jobDays(detail.data.job) ? (
                <div>
                  <dt className="text-muted-foreground">Days returned</dt>
                  <dd>{jobDays(detail.data.job)!.returned ?? "Not finished yet"}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-muted-foreground">Attempts</dt>
                <dd>
                  {detail.data.job.attempt} / {detail.data.job.maxAttempts}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">API calls</dt>
                <dd>{formatInteger(detail.data.job.apiCalls)}</dd>
              </div>
            </dl>
            {detail.data.job.errorMessage ? (
              <p className="mb-4 text-sm text-danger">
                {detail.data.job.errorCode ? `${detail.data.job.errorCode}: ` : ""}
                {detail.data.job.errorMessage}
              </p>
            ) : null}
            {detail.data.logs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No log entries.</p>
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Level</TableHead>
                      <TableHead>Event</TableHead>
                      <TableHead>Endpoint</TableHead>
                      <TableHead>HTTP</TableHead>
                      <TableHead>Message</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.data.logs.map((log, index) => (
                      <TableRow key={`${log.occurredAt}-${index}`}>
                        <TableCell className="whitespace-nowrap text-xs">{formatDateTime(log.occurredAt)}</TableCell>
                        <TableCell>
                          <Badge variant={log.level === "ERROR" ? "destructive" : log.level === "WARN" ? "warning" : "secondary"}>
                            {log.level}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{humanize(log.event)}</TableCell>
                        <TableCell className="font-mono text-xs">{log.endpoint ?? EM_DASH}</TableCell>
                        <TableCell className="text-xs">
                          {log.httpStatus ?? EM_DASH}
                          {log.platformErrorCode ? ` (${log.platformErrorCode})` : ""}
                        </TableCell>
                        <TableCell className="text-xs">{log.message ?? EM_DASH}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function SyncHistoryView() {
  const permissions = useAppSelector((s) => s.auth.user?.permissions);
  const canSeeAll = hasPermission(permissions, "account:read-all");
  const [status, setStatus] = useState<SyncStatus | "">("");
  const [scope, setScope] = useState<AccountScope>("OWN");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  // ?account=<id> (from an account's details): only that account's jobs.
  const params = useSearchParams();
  const accountParam = params?.get("account") ?? "";
  const accountId = /^[0-9a-f-]{36}$/i.test(accountParam) ? accountParam : undefined;

  const jobs = useGetSyncJobsQuery({
    accountId,
    status: status ? [status] : undefined,
    scope: canSeeAll && !accountId ? scope : undefined,
    page,
  });
  const accounts = useGetAccountsQuery({ size: 100 });
  const accountNames = new Map((accounts.data?.items ?? []).map((a) => [a.id, a.displayName]));

  const accountLabel = (job: SyncJob) =>
    job.accountId ? accountNames.get(job.accountId) ?? "Account" : job.connectionId ? "Connection" : "System";

  return (
    <>
      <PageHeader title="Sync history" description="Every synchronisation run with its result and step-by-step log." />
      <section aria-label="Filters" className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Status" className="w-48">
          {(p) => (
            <Select
              {...p}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as SyncStatus | "");
                setPage(0);
              }}
            >
              <option value="">Any status</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {canSeeAll ? (
          <Field label="Accounts" className="w-48">
            {(p) => (
              <Select
                {...p}
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value as AccountScope);
                  setPage(0);
                }}
              >
                <option value="OWN">My accounts</option>
                <option value="ALL">All users (metadata)</option>
              </Select>
            )}
          </Field>
        ) : null}
        <Button variant="outline" onClick={() => jobs.refetch()}>
          Refresh
        </Button>
        {accountId ? (
          <p className="flex items-center gap-2 self-center text-[13px] text-muted-foreground">
            Only {accountNames.get(accountId) ?? "one account"}
            <Link href="/sync-history" className="text-primary hover:underline" onClick={() => setPage(0)}>
              Show all accounts
            </Link>
          </p>
        ) : null}
      </section>

      {jobs.isLoading ? (
        <Skeleton className="h-64" />
      ) : jobs.isError ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : (jobs.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No synchronisation jobs yet" description="Jobs appear after you add accounts or press “Sync now”." />
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Days</TableHead>
                  <TableHead>Trigger</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Finished</TableHead>
                  <TableHead className="text-right">Records</TableHead>
                  <TableHead>
                    <span className="sr-only">Details</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.data!.items.map((job) => (
                  <TableRow key={job.id} className={selected === job.id ? "bg-muted/60" : undefined}>
                    <TableCell>{accountLabel(job)}</TableCell>
                    <TableCell>{platformName(job.platform)}</TableCell>
                    <TableCell>{jobTypeLabel(job.jobType)}</TableCell>
                    <TableCell className="text-xs">
                      {(() => {
                        const days = jobDays(job);
                        if (!days) return EM_DASH;
                        return (
                          <>
                            <span className="whitespace-nowrap">{days.asked}</span>
                            {days.returned ? <p className="mt-0.5 text-muted-foreground">{days.returned}</p> : null}
                          </>
                        );
                      })()}
                    </TableCell>
                    <TableCell>{humanize(job.trigger)}</TableCell>
                    <TableCell>
                      <SyncStatusBadge status={job.status} />
                      {job.errorCode ? <p className="mt-1 text-xs text-danger">{job.errorCode}</p> : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatDateTime(job.startedAt)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{formatDateTime(job.finishedAt)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInteger(job.recordsWritten)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => setSelected(job.id)} aria-label={`Show details of job ${job.id}`}>
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Pagination page={jobs.data?.page} onPageChange={setPage} />
        </>
      )}
      {selected ? <JobDetail jobId={selected} onClose={() => setSelected(null)} /> : null}
    </>
  );
}
