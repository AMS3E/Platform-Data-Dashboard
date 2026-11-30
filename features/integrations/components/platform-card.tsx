"use client";

import Link from "next/link";
import { ArrowRight, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle, type AlertVariant } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { IntegrationHealthBadge } from "@/components/platform/status-badges";
import type { Account, Connection, Integration } from "@/lib/api-types";
import { formatRelativeTime } from "@/lib/format";
import { navigateToExternal } from "@/lib/navigation";
import { countAccounts, platformByCode } from "@/lib/platforms";
import { errorMessage } from "@/lib/problem";
import { useSyncAllAccountsMutation } from "@/features/accounts/api/accounts-api";
import { useDisconnectMutation, useReconnectMutation, useStartConnectMutation } from "../api/integrations-api";
import { rememberConnectOrigin } from "../connect-origin";
import { PLATFORM_INFO } from "../platform-info";
import { describeBulkSync } from "../sync-summary";
import { ConnectionItem } from "./connection-item";
import { SystemUserConnect } from "./system-user-connect";

const SYNCABLE = new Set(["ACTIVE", "SYNC_FAILING"]);

type Message = { variant: AlertVariant; text: string };

export function PlatformCard({
  integration,
  connections,
  accounts,
}: {
  integration: Integration;
  connections: Connection[];
  accounts: Account[];
}) {
  const meta = platformByCode(integration.platform);
  const [startConnect, connectState] = useStartConnectMutation();
  const [reconnect, reconnectState] = useReconnectMutation();
  const [disconnect, disconnectState] = useDisconnectMutation();
  const [syncAll, syncAllState] = useSyncAllAccountsMutation();
  const [toDisconnect, setToDisconnect] = useState<Connection | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const visibleConnections = connections.filter((c) => c.status !== "DISCONNECTED");
  const activeAccounts = accounts.filter((a) => a.status !== "REMOVED");
  const publicAccounts = activeAccounts.filter((a) => a.connectionId === null);
  const syncable = activeAccounts.filter((a) => SYNCABLE.has(a.status));
  const canConnect = integration.enabled && integration.configured && !integration.setupIssue;
  const signIns = `${meta.signInNoun}s`;

  async function onConnect() {
    setMessage(null);
    try {
      const { authorizationUrl } = await startConnect(integration.slug).unwrap();
      rememberConnectOrigin("/platforms");
      navigateToExternal(authorizationUrl);
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The connection could not be started.") });
    }
  }

  async function onReconnect(connection: Connection) {
    setMessage(null);
    try {
      const { authorizationUrl } = await reconnect(connection.id).unwrap();
      rememberConnectOrigin("/platforms");
      navigateToExternal(authorizationUrl);
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The reconnection could not be started.") });
    }
  }

  async function onConfirmDisconnect() {
    if (!toDisconnect) return;
    try {
      await disconnect(toDisconnect.id).unwrap();
      setMessage({ variant: "success", text: `${toDisconnect.externalUserName ?? meta.signInNoun} was disconnected.` });
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The connection could not be disconnected.") });
    } finally {
      setToDisconnect(null);
    }
  }

  async function onSyncAll() {
    setMessage(null);
    try {
      setMessage(describeBulkSync(await syncAll({ platform: [integration.platform] }).unwrap(), meta));
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The sync could not be queued.") });
    }
  }

  const info = PLATFORM_INFO[integration.platform];

  return (
    <Card className="flex flex-col" aria-labelledby={`platform-${integration.slug}`} role="group">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-raised">
              <PlatformLogo platform={integration.platform} decorative />
            </span>
            <div className="min-w-0">
              <h2 id={`platform-${integration.slug}`} className="text-sm font-semibold">
                {integration.displayName || meta.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                {integration.connectionCount} {integration.connectionCount === 1 ? meta.signInNoun : signIns} ·{" "}
                {countAccounts(meta, integration.accountCount)}
                {integration.lastSuccessfulSyncAt ? ` · synced ${formatRelativeTime(integration.lastSuccessfulSyncAt)}` : ""}
              </p>
            </div>
          </div>
          {!integration.configured && !integration.publicAccessConfigured ? (
            <StatusPill kind="not-available" label="Not set up" />
          ) : (
            <IntegrationHealthBadge health={integration.health} />
          )}
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{info.description}</p>
        <ul className="flex flex-wrap gap-1" aria-label="Data collected">
          {info.provides.map((item) => (
            <li key={item} className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {item}
            </li>
          ))}
        </ul>
        <details className="text-xs">
          <summary className="cursor-pointer select-none text-muted-foreground hover:text-foreground">
            Read-only permissions requested ({info.permissions.length})
          </summary>
          <ul className="mt-2 space-y-1 border-l border-border pl-3">
            {info.permissions.map((p) => (
              <li key={p.scope} className="text-muted-foreground">
                <span className="text-foreground">{p.meaning}</span>{" "}
                <code className="text-[11px] text-subtle-foreground">{p.scope}</code>
              </li>
            ))}
          </ul>
          {info.note ? <p className="mt-2 text-subtle-foreground">{info.note}</p> : null}
        </details>
      </div>

      <div className="flex flex-1 flex-col gap-3 border-t border-border p-4">
        {!integration.configured && integration.publicAccessConfigured ? (
          <Alert variant="info">
            <AlertDescription>
              Signing in with {meta.name} is not set up on the server yet, so accounts cannot be added. An administrator must
              add the platform&rsquo;s OAuth client credentials. Public {meta.accountNounPlural} can already be tracked.
            </AlertDescription>
          </Alert>
        ) : !integration.configured ? (
          <Alert variant="warning">
            <AlertDescription>
              {meta.name} is not set up on this server. An administrator must add the platform&rsquo;s app credentials before
              accounts can be connected.
            </AlertDescription>
          </Alert>
        ) : integration.setupIssue ? (
          <Alert variant="warning">
            <AlertTitle>Signing in with {meta.name} is not ready yet</AlertTitle>
            <AlertDescription>{integration.setupIssue}</AlertDescription>
          </Alert>
        ) : null}

        <div aria-live="polite">{message ? <Alert variant={message.variant}><AlertDescription>{message.text}</AlertDescription></Alert> : null}</div>

        {visibleConnections.length > 0 ? (
          <section aria-labelledby={`signins-${integration.slug}`} className="flex flex-col gap-2">
            <h3 id={`signins-${integration.slug}`} className="text-xs font-medium text-muted-foreground">
              {signIns.charAt(0).toUpperCase() + signIns.slice(1)} · {visibleConnections.length}
            </h3>
            <ul className="flex flex-col gap-2">
              {visibleConnections.map((connection) => (
                <ConnectionItem
                  key={connection.id}
                  connection={connection}
                  accounts={activeAccounts.filter((a) => a.connectionId === connection.id)}
                  meta={meta}
                  reconnecting={reconnectState.isLoading && reconnectState.originalArgs === connection.id}
                  onReconnect={onReconnect}
                  onDisconnect={setToDisconnect}
                  onMessage={setMessage}
                />
              ))}
            </ul>
          </section>
        ) : (
          <p className="text-[13px] text-muted-foreground">
            No {meta.signInNoun} is connected yet. The owner signs in on {meta.name}&rsquo;s own page to grant access; this
            dashboard never sees the password. You can add as many {signIns} as you need.
          </p>
        )}

        {publicAccounts.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Also tracking {countAccounts(meta, publicAccounts.length)} without sign-in (public statistics only).
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
        <Button size="sm" onClick={onConnect} loading={connectState.isLoading} disabled={!canConnect}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {visibleConnections.length === 0 ? `Connect ${meta.name}` : `Add ${meta.signInNoun}`}
        </Button>
        {integration.platform === "FACEBOOK" ? <SystemUserConnect disabled={!canConnect} /> : null}
        <Button variant="secondary" size="sm" onClick={onSyncAll} loading={syncAllState.isLoading} disabled={syncable.length === 0}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Sync all
        </Button>
        <Link href={`/accounts?platform=${integration.platform}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Manage {meta.accountNounPlural}
        </Link>
        {integration.supportsPublicAccess && integration.publicAccessConfigured ? (
          <Link href="/accounts?connect=public" className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Track a public channel <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <ConfirmDialog
        open={toDisconnect !== null}
        title={`Disconnect ${toDisconnect?.externalUserName ?? meta.signInNoun}?`}
        description={
          <>
            Access is revoked at {meta.name}, stored credentials are deleted and the {meta.accountNounPlural} added through
            this {meta.signInNoun} stop syncing. Your other {signIns} are not affected.
            {integration.platform === "YOUTUBE"
              ? " Data obtained with this authorization is deleted within 24 hours, as YouTube’s policy requires."
              : ""}
          </>
        }
        confirmLabel="Disconnect"
        loading={disconnectState.isLoading}
        onConfirm={onConfirmDisconnect}
        onCancel={() => setToDisconnect(null)}
      />
    </Card>
  );
}
