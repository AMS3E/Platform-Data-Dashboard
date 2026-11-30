import type { SyncJob } from "@/lib/api-types";
import { formatDateTime, formatInteger } from "@/lib/format";
import { platformName } from "@/lib/platforms";

/** What fixes a failed or delayed sync: reconnect, try again, or nothing to do (the dashboard retries by itself). */
export type GuidanceAction = "reconnect" | "retry" | "wait" | "admin" | null;

export interface SyncGuidance {
  /** Short summary for the history table. */
  title: string;
  /** What happened and what to do, in plain words. */
  detail: string;
  action: GuidanceAction;
}

/**
 * Plain-language troubleshooting for a finished or waiting job, from the error code the sync engine stores
 * (`sync_jobs.error_code`). The technical message stays available separately, behind "Technical details".
 */
export function syncGuidance(job: SyncJob): SyncGuidance | null {
  const platform = platformName(job.platform);
  if (job.status === "SUCCEEDED") return null;
  if (job.status === "PARTIAL") {
    return {
      title: "Finished with warnings",
      detail: job.errorMessage ?? `${platform} returned only part of the data asked for. What was returned is stored.`,
      action: null,
    };
  }
  if (job.status === "CANCELLED") {
    return {
      title: "Cancelled",
      detail: "This sync was stopped before it ran, for example because the account was removed, paused or a newer sync replaced it.",
      action: null,
    };
  }
  const waiting = job.status === "QUEUED" && job.nextAttemptAt ? ` The next attempt is ${formatDateTime(job.nextAttemptAt)}.` : "";
  switch (job.errorCode) {
    case "TOKEN_INVALID":
      return {
        title: "Sign-in no longer accepted",
        detail: `${platform} rejected the stored sign-in: it expired or access was removed. Reconnect to continue syncing.`,
        action: "reconnect",
      };
    case "PERMISSION_MISSING":
      return {
        title: "A permission is missing",
        detail: `${platform} refused because a permission was not granted, or your role on this account no longer allows it. Reconnect and allow every permission requested.`,
        action: "reconnect",
      };
    case "RATE_LIMITED":
      return {
        title: `${platform} asked to slow down`,
        detail: `Too many requests were sent to ${platform} in a short time. The dashboard retries automatically.${waiting}`,
        action: "wait",
      };
    case "QUOTA_EXHAUSTED":
      return {
        title: "API quota used up",
        detail: `The daily or hourly ${platform} API quota is used up. The dashboard retries automatically once it resets.${waiting}`,
        action: "wait",
      };
    case "PLATFORM_UNAVAILABLE":
      return {
        title: `${platform} could not be reached`,
        detail: `${platform} did not answer, answered too slowly or was temporarily unavailable. This is usually temporary: retry in a few minutes.${waiting}`,
        action: "retry",
      };
    case "PLATFORM_NOT_CONFIGURED":
      return {
        title: "Not set up on the server",
        detail: `Something ${platform} needs is missing on the server (for example an API that is not enabled, or missing credentials). An administrator has to fix it; then retry.`,
        action: "admin",
      };
    case "PLATFORM_CONTRACT":
      return {
        title: `Unexpected answer from ${platform}`,
        detail: `${platform} answered in a way the dashboard did not expect. Retry later; if it keeps failing, an administrator can check the server log.`,
        action: "retry",
      };
    case "INTERNAL_ERROR":
      return {
        title: "Unexpected error",
        detail: "The dashboard failed while saving or processing the data. Retry; if it keeps failing, an administrator can check the server log.",
        action: "retry",
      };
    default:
      if (job.status === "FAILED") {
        return { title: "Sync failed", detail: "The sync did not finish. Retry; the technical details below say more.", action: "retry" };
      }
      return null;
  }
}

/** "45 s", "3 min 12 s", "1 h 4 min"; null without both a start and an end. */
export function jobDuration(job: Pick<SyncJob, "startedAt" | "finishedAt">): string | null {
  if (!job.startedAt || !job.finishedAt) return null;
  const seconds = Math.max(0, Math.round((Date.parse(job.finishedAt) - Date.parse(job.startedAt)) / 1000));
  if (Number.isNaN(seconds)) return null;
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min${seconds % 60 ? ` ${seconds % 60} s` : ""}`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

/** One line for the history table: what came of the job. */
export function jobSummary(job: SyncJob): string {
  if (job.status === "RUNNING") return job.recordsWritten ? `${formatInteger(job.recordsWritten)} values stored so far` : "In progress";
  if (job.status === "QUEUED") return job.nextAttemptAt ? `Waiting until ${formatDateTime(job.nextAttemptAt)}` : "Waiting to start";
  if (job.status === "SUCCEEDED") return job.recordsWritten ? `${formatInteger(job.recordsWritten)} values stored` : "Up to date";
  return syncGuidance(job)?.title ?? "";
}
