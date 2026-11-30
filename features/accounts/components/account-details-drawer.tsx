"use client";

import { skipToken } from "@reduxjs/toolkit/query";
import { useRef, useState } from "react";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useReconnectMutation } from "@/features/integrations/api/integrations-api";
import { rememberConnectOrigin } from "@/features/integrations/connect-origin";
import { syncApi, useGetSyncJobsQuery } from "@/features/sync/api/sync-api";
import type { Account, AccountDetail, SyncJob } from "@/lib/api-types";
import { formatInteger } from "@/lib/format";
import { navigateToExternal } from "@/lib/navigation";
import { errorCode, errorMessage } from "@/lib/problem";
import { RECONNECT_STATUSES } from "../account-filters";
import { accountsApi, useGetAccountQuery, useTriggerSyncMutation } from "../api/accounts-api";
import type { DetailsSection } from "./account-row-actions";
import { ConnectionCard } from "./account-detail/connection-card";
import { DetailHeader, type SyncFeedback } from "./account-detail/detail-header";
import { OverviewFacts } from "./account-detail/overview-facts";
import { PermissionsCard } from "./account-detail/permissions-card";
import { syncGuidance } from "./account-detail/sync-guidance";
import { SyncHistoryCard } from "./account-detail/sync-history-card";

const HISTORY_PAGE = 10;
const ACTIVE_JOB = new Set(["QUEUED", "RUNNING"]);

/**
 * Account details in a wide side drawer (full screen on phones): overview, connection, permissions and
 * synchronization history, with the account's actions. Opened from the Accounts page (`?account=<id>`).
 */
export function AccountDetailsDrawer({
  accountId,
  section,
  onClose,
  onRemove,
}: {
  /** "" = closed. */
  accountId: string;
  section: DetailsSection;
  onClose: () => void;
  onRemove: (account: Account) => void;
}) {
  const open = !!accountId;
  // Poll the details only while a sync of this account is queued or running (to show its progress and end).
  const cached = accountsApi.endpoints.getAccount.useQueryState(open ? accountId : skipToken);
  const syncing = !!cached.data?.syncStatus.activeJob;
  const detail = useGetAccountQuery(open ? accountId : skipToken, { pollingInterval: syncing ? 3_000 : 0, skipPollingIfUnfocused: true });

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <SheetContent
        size="wide"
        onOpenAutoFocus={(event) => {
          // "Manage permissions" with the account already loaded: start at the Permissions heading instead of the
          // first button (when it loads later, the heading focuses itself as it appears).
          if (section !== "permissions") return;
          const heading = (event.target as HTMLElement | null)?.querySelector<HTMLElement>("[data-section='permissions']");
          if (heading) {
            event.preventDefault();
            heading.dataset.focused = "1";
            heading.scrollIntoView({ block: "start" });
            heading.focus({ preventScroll: true });
          }
        }}
      >
        {detail.isLoading || (!detail.data && !detail.isError) ? (
          <>
            <SheetHeader>
              <SheetTitle>Account details</SheetTitle>
              <SheetDescription>Loading…</SheetDescription>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-4" aria-busy="true">
              <Skeleton className="h-28" />
              <div className="grid gap-4 lg:grid-cols-2">
                <Skeleton className="h-56" />
                <Skeleton className="h-56" />
              </div>
              <Skeleton className="h-40" />
            </SheetBody>
          </>
        ) : detail.isError || !detail.data ? (
          <>
            <SheetHeader>
              <SheetTitle>Account details</SheetTitle>
              <SheetDescription>The account could not be loaded.</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <ErrorState error={detail.error} onRetry={detail.refetch} title="Account details could not be loaded" />
            </SheetBody>
          </>
        ) : (
          // Keyed by account: switching accounts starts with fresh feedback and a fresh history length.
          <DrawerContent key={detail.data.account.id} detail={detail.data} section={section} onClose={onClose} onRemove={onRemove} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerContent({
  detail,
  section,
  onClose,
  onRemove,
}: {
  detail: AccountDetail;
  section: DetailsSection;
  onClose: () => void;
  onRemove: (account: Account) => void;
}) {
  const { account, syncStatus } = detail;
  const [historySize, setHistorySize] = useState(HISTORY_PAGE);
  const historyArgs = { accountId: account.id, size: historySize };
  const cachedJobs = syncApi.endpoints.getSyncJobs.useQueryState(historyArgs);
  const jobsActive = !!syncStatus.activeJob || (cachedJobs.data?.items ?? []).some((j) => ACTIVE_JOB.has(j.status));
  const jobs = useGetSyncJobsQuery(historyArgs, { pollingInterval: jobsActive ? 5_000 : 0, skipPollingIfUnfocused: true });

  const [triggerSync, triggerState] = useTriggerSyncMutation();
  const [reconnect, reconnectState] = useReconnectMutation();
  const [request, setRequest] = useState<{ jobId: string } | { error: SyncFeedback } | null>(null);
  const permissionsHeading = useRef<HTMLHeadingElement | null>(null);

  const needsReconnect = RECONNECT_STATUSES.has(account.status);
  const syncBlocked = triggerState.isLoading || !!syncStatus.activeJob || needsReconnect || account.status === "PAUSED";

  async function onSync() {
    if (syncBlocked) return; // one request at a time; a queued or running sync is not asked for again
    setRequest(null);
    try {
      const job = await triggerSync(account.id).unwrap();
      setRequest({ jobId: job.id });
    } catch (error) {
      const alreadyRunning = errorCode(error as never) === "sync-already-running";
      setRequest({
        error: alreadyRunning
          ? { variant: "info", text: "A sync of this account is already running; its progress shows here." }
          : { variant: "destructive", text: errorMessage(error as never, "The sync could not be started.") },
      });
    }
  }

  async function onReconnect() {
    if (!account.connectionId) return;
    setRequest(null);
    try {
      const { authorizationUrl } = await reconnect(account.connectionId).unwrap();
      rememberConnectOrigin("/accounts");
      navigateToExternal(authorizationUrl);
    } catch (error) {
      setRequest({ error: { variant: "destructive", text: errorMessage(error as never, "The reconnection could not be started.") } });
    }
  }

  function onManagePermissions() {
    const heading = permissionsHeading.current;
    if (!heading) return;
    heading.scrollIntoView({ block: "start", behavior: "smooth" });
    heading.focus({ preventScroll: true });
  }

  // "Manage permissions" from the list opens the drawer here when the details load after it opened.
  const headingRef = (element: HTMLHeadingElement | null) => {
    permissionsHeading.current = element;
    if (element && section === "permissions" && !element.dataset.focused) {
      element.dataset.focused = "1";
      element.scrollIntoView({ block: "start" });
      element.focus({ preventScroll: true });
    }
  };

  const feedback = syncFeedback(request, syncStatus.activeJob, jobs.data?.items ?? []);

  return (
    <>
      <DetailHeader
        detail={detail}
        syncRequested={triggerState.isLoading}
        feedback={feedback}
        onSync={onSync}
        onReconnect={onReconnect}
        reconnecting={reconnectState.isLoading}
        onManagePermissions={onManagePermissions}
        onRemove={() => onRemove(account)}
        onLeave={onClose}
      />
      <SheetBody className="flex flex-col gap-4 bg-background/60">
        <OverviewFacts detail={detail} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <ConnectionCard detail={detail} onReconnect={onReconnect} reconnecting={reconnectState.isLoading} />
          <PermissionsCard detail={detail} onReconnect={onReconnect} reconnecting={reconnectState.isLoading} headingRef={headingRef} />
        </div>
        <SyncHistoryCard
          account={account}
          jobs={jobs}
          onShowMore={() => setHistorySize((size) => Math.min(size + HISTORY_PAGE, 100))}
          actions={{ onRetry: onSync, retryDisabled: syncBlocked, onReconnect, reconnecting: reconnectState.isLoading }}
        />
      </SheetBody>
    </>
  );
}

/** What became of the sync asked for here: started, running (with progress), finished, failed. */
function syncFeedback(
  request: { jobId: string } | { error: SyncFeedback } | null,
  activeJob: AccountDetail["syncStatus"]["activeJob"],
  jobs: SyncJob[],
): SyncFeedback | null {
  if (!request) return null;
  if ("error" in request) return request.error;
  const job = jobs.find((j) => j.id === request.jobId);
  if (!job || ACTIVE_JOB.has(job.status)) {
    const progress = activeJob?.recordsWritten ? ` ${formatInteger(activeJob.recordsWritten)} values stored so far.` : "";
    return { variant: "info", text: job?.status === "RUNNING" || activeJob?.status === "RUNNING" ? `Syncing now.${progress}` : "Sync started; it runs in the background." };
  }
  // The job asked for here is done; the account may already be busy with another one (scheduled or follow-up).
  const another = activeJob && activeJob.id !== job.id ? " Another sync of this account is running now." : "";
  if (job.status === "SUCCEEDED") return { variant: "success", text: `Sync finished: ${formatInteger(job.recordsWritten)} values stored.${another}` };
  if (job.status === "PARTIAL") return { variant: "warning", text: `Sync finished with warnings: ${syncGuidance(job)?.detail ?? ""}${another}` };
  if (job.status === "CANCELLED") return { variant: "info", text: `The sync was cancelled.${another}` };
  const guidance = syncGuidance(job);
  return {
    variant: "destructive",
    text: `Sync failed: ${guidance?.title ?? "see Sync history below"}. Open it in Sync history below for what to do.${another}`,
  };
}
