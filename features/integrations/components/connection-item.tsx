"use client";

import Link from "next/link";
import { ListChecks, RefreshCw, RotateCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { AccountStatusBadge, ConnectionStatusBadge } from "@/components/platform/status-badges";
import type { Account, Connection } from "@/lib/api-types";
import { useNow } from "@/hooks/use-now";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { countAccounts, type PlatformMeta } from "@/lib/platforms";
import { errorMessage } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { useSyncConnectionMutation } from "../api/integrations-api";
import { describeBulkSync, type SyncSummary } from "../sync-summary";
import { isSystemUserConnection, SystemUserConnect } from "./system-user-connect";

const DAY_MS = 86_400_000;

/**
 * When the platform ends this sign-in. Google ends sign-ins 7 days after consent while the app is in Testing mode.
 * Facebook stops sharing data 90 days after the person last signed in through the app (Page tokens included). After
 * that, syncing stops until the owner reconnects.
 */
function AuthorizationExpiry({ expiresAt, meta }: { expiresAt: string | null; meta: PlatformMeta }) {
  const now = useNow();
  if (!expiresAt) return null;
  const remaining = new Date(expiresAt).getTime() - now;
  const google = meta.code === "YOUTUBE" || meta.code === "GOOGLE_ANALYTICS";
  const facebook = meta.code === "FACEBOOK";
  const warnBefore = (facebook ? 7 : 2) * DAY_MS;
  const why = google
    ? "Google limits sign-ins to 7 days while the app is in Testing mode."
    : facebook
      ? "Facebook stops sharing Page data 90 days after the last sign-in through this dashboard; reconnecting starts a new 90 days."
      : meta.code === "TIKTOK"
        ? "TikTok access tokens are renewed automatically; the sign-in ends when TikTok’s refresh token expires."
        : `${meta.name} limits how long a sign-in lasts.`;
  const what = facebook ? "Facebook access" : "Sign-in";
  if (remaining <= 0) {
    return (
      <p className="mt-1 px-3 text-xs text-danger">
        {facebook ? "Facebook access ended" : "This sign-in ended"} on {formatDateTime(expiresAt)}. Reconnect to continue
        syncing. {why}
      </p>
    );
  }
  return (
    <p className={cn("mt-1 px-3 text-xs", remaining <= warnBefore ? "text-warning" : "text-muted-foreground")}>
      <span title={why}>
        {what} ends {formatRelativeTime(expiresAt, now)} ({formatDateTime(expiresAt)})
        {remaining <= warnBefore ? ". Reconnect before then to keep syncing." : ""}
      </span>
      <span className="sr-only">. {why}</span>
    </p>
  );
}

/**
 * One platform sign-in (for example one Google account): its status, the accounts added through it, and the
 * actions that apply to that sign-in only.
 */
export function ConnectionItem({
  connection,
  accounts,
  meta,
  reconnecting,
  onReconnect,
  onDisconnect,
  onMessage,
}: {
  connection: Connection;
  accounts: Account[];
  meta: PlatformMeta;
  reconnecting: boolean;
  onReconnect: (connection: Connection) => void;
  onDisconnect: (connection: Connection) => void;
  onMessage: (message: SyncSummary | { variant: "destructive"; text: string }) => void;
}) {
  const [syncConnection, syncState] = useSyncConnectionMutation();
  const name = connection.externalUserName ?? `Authorized ${meta.signInNoun}`;
  const headingId = `connection-${connection.id}`;

  async function onSync() {
    try {
      const summary = describeBulkSync(await syncConnection(connection.id).unwrap(), meta);
      onMessage({ variant: summary.variant, text: `${name}: ${summary.text}` });
    } catch (error) {
      onMessage({ variant: "destructive", text: errorMessage(error as never, "The sync could not be queued.") });
    }
  }

  return (
    <li className="rounded-md border border-border bg-background/40" aria-labelledby={headingId}>
      <div className="flex items-start justify-between gap-2 px-3 pt-3">
        <div className="min-w-0 flex-1">
          <p id={headingId} className="truncate text-[13px] font-medium">
            {name}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {countAccounts(meta, connection.accountCount)} ·{" "}
            {connection.lastSuccessfulSyncAt ? `synced ${formatRelativeTime(connection.lastSuccessfulSyncAt)}` : "not synced yet"}{" "}
            · <span title={formatDateTime(connection.connectedAt)}>connected {formatRelativeTime(connection.connectedAt)}</span>
          </p>
        </div>
        <span className="shrink-0">
          <ConnectionStatusBadge status={connection.status} />
        </span>
      </div>
      {connection.statusReason ? <p className="mt-1 px-3 text-xs text-warning">{connection.statusReason}</p> : null}
      <AuthorizationExpiry expiresAt={connection.authorizationExpiresAt} meta={meta} />
      {connection.missingScopes.length > 0 ? (
        <p className="mt-1 px-3 text-xs text-warning">Missing permissions: {connection.missingScopes.join(", ")}</p>
      ) : null}

      {accounts.length > 0 ? (
        <ul className="mt-2.5 space-y-1.5 border-t border-border px-3 py-2.5" aria-label={`${meta.accountNounPlural} added through ${name}`}>
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center gap-2 text-[13px]">
              <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} size="sm" />
              <Link href={`/analytics/${meta.slug}/${account.id}`} className="min-w-0 flex-1 truncate hover:underline">
                {account.displayName}
              </Link>
              <AccountStatusBadge status={account.status} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2.5 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
          No {meta.accountNoun} added from this {meta.signInNoun} yet.
          {connection.status === "ACTIVE" ? ` Choose ${meta.accountNounPlural} to see their analytics.` : null}
        </p>
      )}

      <div className="flex flex-wrap gap-1.5 border-t border-border px-3 py-2">
        {connection.status === "ACTIVE" ? (
          // The list of channels, Pages or properties this sign-in shares, where more can be added.
          <Button variant={accounts.length === 0 ? "default" : "secondary"} size="xs" asChild>
            <Link href={`/platforms/connections/${connection.id}/select`} aria-label={`Choose ${meta.accountNounPlural} from ${name}`}>
              <ListChecks className="h-3 w-3" aria-hidden="true" /> Choose {meta.accountNounPlural}
            </Link>
          </Button>
        ) : null}
        <Button
          variant="secondary"
          size="xs"
          onClick={onSync}
          loading={syncState.isLoading}
          disabled={connection.accountCount === 0}
          aria-label={`Sync ${name}`}
        >
          <RotateCw className="h-3 w-3" aria-hidden="true" /> Sync
        </Button>
        {isSystemUserConnection(connection) ? (
          // A Business system user has no Facebook login: it is renewed with a new token.
          <SystemUserConnect label="Replace token" size="xs" />
        ) : (
          <Button variant="secondary" size="xs" onClick={() => onReconnect(connection)} loading={reconnecting} aria-label={`Reconnect ${name}`}>
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reconnect
          </Button>
        )}
        <Button
          variant="ghost"
          size="xs"
          className="hover:text-danger"
          onClick={() => onDisconnect(connection)}
          aria-label={`Disconnect ${name}`}
        >
          <Unplug className="h-3 w-3" aria-hidden="true" /> Disconnect
        </Button>
      </div>
    </li>
  );
}
