import type { SyncJob, SyncJobType } from "@/lib/api-types";
import { formatDayRange, humanize } from "@/lib/format";
import { platformName } from "@/lib/platforms";

/** What each job reads, in the words the activity feed uses. */
const JOB_TYPE_LABELS: Record<SyncJobType, string> = {
  BACKFILL: "History import",
  ACCOUNT_METRICS: "Metrics sync",
  CHANNEL_STATISTICS: "Statistics refresh",
  CONTENT_METRICS: "Video statistics refresh",
  HISTORY_REFRESH: "History refresh",
  TOKEN_VALIDATION: "Authorization check",
  RETENTION_PURGE: "Data retention clean-up",
};

export function jobTypeLabel(type: SyncJobType): string {
  return JOB_TYPE_LABELS[type] ?? humanize(type);
}

/** Jobs that ask a platform for daily analytics, so asked-for and returned days mean something. */
const DAILY_JOB_TYPES: SyncJobType[] = ["ACCOUNT_METRICS", "BACKFILL", "HISTORY_REFRESH"];

/**
 * The days a job asked for and the days the platform returned, e.g. "Nov 12 – 18, 2026" and "YouTube returned
 * Nov 12 – 17, 2026". A finished job without returned days says so; a running one says nothing yet.
 */
export function jobDays(job: SyncJob): { asked: string; returned: string | null } | null {
  if (!DAILY_JOB_TYPES.includes(job.jobType) || !job.rangeStart || !job.rangeEnd) return null;
  const platform = platformName(job.platform);
  const finished = job.status === "SUCCEEDED" || job.status === "PARTIAL" || job.status === "FAILED";
  const returned = job.reportedFrom && job.reportedTo
    ? `${platform} returned ${formatDayRange(job.reportedFrom, job.reportedTo)}`
    : finished ? `${platform} returned no daily values` : null;
  return { asked: formatDayRange(job.rangeStart, job.rangeEnd), returned };
}
