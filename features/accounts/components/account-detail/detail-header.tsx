"use client";

import Link from "next/link";
import { BarChart3, Copy, EllipsisVertical, ExternalLink, KeyRound, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Alert, AlertDescription, type AlertVariant } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status-pill";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { PlatformLabel } from "@/components/platform/platform-logo";
import { AccountStatusBadge, ConnectionStatusBadge } from "@/components/platform/status-badges";
import { useNow } from "@/hooks/use-now";
import type { AccountDetail } from "@/lib/api-types";
import { formatInteger } from "@/lib/format";
import { ACCOUNT_TYPE_LABELS, platformByCode } from "@/lib/platforms";
import { RECONNECT_STATUSES } from "../../account-filters";
import { authorizationProblem } from "./connection-health";

export interface SyncFeedback {
  variant: AlertVariant;
  text: string;
}

/**
 * Header of the account details: identity, account and sign-in status, the frequent actions (Sync now, Open
 * analytics, or Reconnect when the sign-in no longer works) and the others in a menu. Sync feedback is announced here.
 */
export function DetailHeader({
  detail,
  syncRequested,
  feedback,
  onSync,
  onReconnect,
  reconnecting,
  onManagePermissions,
  onRemove,
  onLeave,
}: {
  detail: AccountDetail;
  /** The sync request is on its way (before the job shows up as active). */
  syncRequested: boolean;
  feedback: SyncFeedback | null;
  onSync: () => void;
  onReconnect: () => void;
  reconnecting: boolean;
  onManagePermissions: () => void;
  onRemove: () => void;
  /** Called before following a link out of the drawer. */
  onLeave: () => void;
}) {
  const { account, connection, syncStatus } = detail;
  const meta = platformByCode(account.platform);
  const active = syncStatus.activeJob;
  const now = useNow();
  const problem = authorizationProblem(detail, now);
  const showReconnect = !!account.connectionId && (RECONNECT_STATUSES.has(account.status) || problem?.blocking === true);
  const canSync = account.status !== "PAUSED" && !showReconnect;
  // Menu items that open something else run once the menu has closed (see AccountRowActions).
  const afterClose = useRef<(() => void) | null>(null);

  return (
    <SheetHeader className="gap-3 pr-4 sm:pr-14">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-center gap-3 pr-10 md:pr-0">
          <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} size="lg" withPlatform />
          <div className="min-w-0">
            <SheetTitle className="truncate text-lg">{account.displayName}</SheetTitle>
            <SheetDescription className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <PlatformLabel platform={account.platform} />
              <span aria-hidden="true">·</span>
              <span>{ACCOUNT_TYPE_LABELS[account.accountType]}</span>
              {account.handle ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{account.handle}</span>
                </>
              ) : null}
            </SheetDescription>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {showReconnect ? (
            <Button size="sm" onClick={onReconnect} loading={reconnecting}>
              {reconnecting ? null : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />} Reconnect
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={onSync}
              loading={syncRequested || !!active}
              disabled={!canSync}
              title={!canSync ? "This account is paused" : undefined}
            >
              {syncRequested || active ? null : account.status === "SYNC_FAILING" ? (
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {active ? "Syncing…" : syncRequested ? "Starting…" : account.status === "SYNC_FAILING" ? "Retry sync" : "Sync now"}
            </Button>
          )}
          <Link href={`/analytics/${meta.slug}/${account.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })} onClick={onLeave}>
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> Open analytics
          </Link>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label="Manage account">
                <EllipsisVertical className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onCloseAutoFocus={() => {
                const run = afterClose.current;
                afterClose.current = null;
                if (run) setTimeout(run, 0);
              }}
            >
              {account.connectionId ? (
                <DropdownMenuItem
                  disabled={reconnecting}
                  onSelect={() => {
                    afterClose.current = onReconnect;
                  }}
                >
                  <KeyRound aria-hidden="true" /> Reconnect {meta.signInNoun}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onSelect={() => {
                  afterClose.current = onManagePermissions;
                }}
              >
                <ShieldCheck aria-hidden="true" /> Manage permissions
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigator.clipboard?.writeText(account.externalAccountId).catch(() => undefined)}>
                <Copy aria-hidden="true" /> Copy platform ID
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/accounts/${account.id}`} onClick={onLeave}>
                  <ExternalLink aria-hidden="true" /> Open full page
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  afterClose.current = onRemove;
                }}
              >
                <Trash2 aria-hidden="true" /> Remove account…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <AccountStatusBadge status={account.status} prefix="Account" />
        {connection ? (
          <ConnectionStatusBadge status={connection.status} prefix="Sign-in" />
        ) : (
          <StatusPill kind="public" label="Public data, no sign-in" />
        )}
        {problem && !problem.blocking ? <StatusPill kind="attention" label={problem.title} /> : null}
        {active ? (
          <StatusPill
            kind="syncing"
            label={active.recordsWritten ? `Syncing · ${formatInteger(active.recordsWritten)} values stored` : "Syncing"}
          />
        ) : null}
      </div>

      {account.statusReason && account.status !== "ACTIVE" ? (
        <Alert variant={account.status === "SYNC_FAILING" ? "destructive" : "warning"}>
          <AlertDescription>{account.statusReason}</AlertDescription>
        </Alert>
      ) : null}

      {feedback ? (
        <Alert variant={feedback.variant}>
          <AlertDescription>{feedback.text}</AlertDescription>
        </Alert>
      ) : null}
      {/* Always present (live regions announce changes, not their first appearance); out of the layout flow. */}
      <p className="sr-only" aria-live="polite">
        {feedback?.text ?? ""}
      </p>
    </SheetHeader>
  );
}
