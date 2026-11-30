"use client";

import Link from "next/link";
import { Eye, KeyRound, RefreshCw, Unplug } from "lucide-react";
import { useState } from "react";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { AccessModeBadge, AccountStatusBadge } from "@/components/platform/status-badges";
import { Alert, AlertDescription, type AlertVariant } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useTriggerSyncMutation } from "@/features/accounts/api/accounts-api";
import { RemoveAccountDialog } from "@/features/accounts/components/remove-account-dialog";
import { useReconnectMutation } from "@/features/integrations/api/integrations-api";
import type { Account } from "@/lib/api-types";
import { formatRelativeTime } from "@/lib/format";
import { navigateToExternal } from "@/lib/navigation";
import { platformByCode } from "@/lib/platforms";
import { errorMessage } from "@/lib/problem";

const NEEDS_RECONNECT = new Set(["NEEDS_REAUTH", "PERMISSION_MISSING"]);

/** Every account with its health and the actions that fix it: view, sync now, reconnect, disconnect. */
export function AccountStatusTable({ accounts }: { accounts: Account[] }) {
  const [triggerSync, syncState] = useTriggerSyncMutation();
  const [reconnect, reconnectState] = useReconnectMutation();
  const [removing, setRemoving] = useState<Account | null>(null);
  const [message, setMessage] = useState<{ variant: AlertVariant; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const sorted = [...accounts]
    .filter((a) => a.status !== "REMOVED")
    .sort((a, b) => Number(NEEDS_RECONNECT.has(b.status) || b.status === "SYNC_FAILING") - Number(NEEDS_RECONNECT.has(a.status) || a.status === "SYNC_FAILING") || a.displayName.localeCompare(b.displayName));

  async function onSync(account: Account) {
    setMessage(null);
    setBusyId(account.id);
    try {
      await triggerSync(account.id).unwrap();
      setMessage({ variant: "success", text: `Sync queued for ${account.displayName}.` });
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The sync could not be started.") });
    } finally {
      setBusyId(null);
    }
  }

  async function onReconnect(account: Account) {
    if (!account.connectionId) return;
    setMessage(null);
    setBusyId(account.id);
    try {
      const { authorizationUrl } = await reconnect(account.connectionId).unwrap();
      navigateToExternal(authorizationUrl);
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The reconnection could not be started.") });
      setBusyId(null);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <SectionHeader
        title="Account status"
        description="Connection health and the last successful sync of each account."
        actions={
          <Link href="/accounts" className="text-xs font-medium text-primary hover:underline">
            Manage accounts
          </Link>
        }
      />
      {message ? <Alert variant={message.variant}><AlertDescription>{message.text}</AlertDescription></Alert> : null}
      {sorted.length === 0 ? (
        <EmptyState compact title="No accounts yet" description="Accounts you add from Connected Platforms appear here." />
      ) : (
        <div className="relative -mx-4 overflow-x-auto">
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Account</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Access</TableHead>
                <TableHead>Last sync</TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((account) => {
                const meta = platformByCode(account.platform);
                const needsReconnect = NEEDS_RECONNECT.has(account.status) && !!account.connectionId;
                const busy = busyId === account.id && (syncState.isLoading || reconnectState.isLoading);
                return (
                  <TableRow key={account.id}>
                    <TableCell className="pl-4">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} withPlatform />
                        <div className="min-w-0">
                          <p className="max-w-56 truncate font-medium">{account.displayName}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {meta.name}
                            {account.handle ? ` · ${account.handle}` : ""}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-0.5">
                        <AccountStatusBadge status={account.status} />
                        {account.statusReason && account.status !== "ACTIVE" ? (
                          <span className="max-w-56 truncate text-[11px] text-subtle-foreground" title={account.statusReason}>
                            {account.statusReason}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <AccessModeBadge mode={account.accessMode} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {account.lastSuccessfulSyncAt ? (
                        <time dateTime={account.lastSuccessfulSyncAt}>{formatRelativeTime(account.lastSuccessfulSyncAt)}</time>
                      ) : (
                        "Not yet"
                      )}
                    </TableCell>
                    <TableCell className="pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/analytics/${meta.slug}/${account.id}`}
                          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                          aria-label={`View ${account.displayName} analytics`}
                          title="View analytics"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        {needsReconnect ? (
                          <Button size="xs" variant="secondary" onClick={() => onReconnect(account)} loading={busy} aria-label={`Reconnect ${account.displayName}`}>
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Reconnect
                          </Button>
                        ) : (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => onSync(account)}
                            loading={busy}
                            aria-label={`Sync ${account.displayName} now`}
                            title="Sync now"
                          >
                            {busy ? null : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setRemoving(account)}
                          aria-label={`Disconnect ${account.displayName}`}
                          title="Disconnect"
                          className="hover:text-danger"
                        >
                          <Unplug className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <RemoveAccountDialog
        account={removing}
        onClose={() => setRemoving(null)}
        onRemoved={(a) => setMessage({ variant: "success", text: `${a.displayName} was disconnected.` })}
      />
    </Card>
  );
}
