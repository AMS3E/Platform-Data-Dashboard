"use client";

import Link from "next/link";
import { ArrowLeft, Eye, Plus } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { useGetIntegrationsQuery, useStartConnectMutation } from "@/features/integrations/api/integrations-api";
import { SystemUserConnect } from "@/features/integrations/components/system-user-connect";
import { rememberConnectOrigin } from "@/features/integrations/connect-origin";
import { PLATFORM_INFO } from "@/features/integrations/platform-info";
import type { Integration, PlatformCode } from "@/lib/api-types";
import { navigateToExternal } from "@/lib/navigation";
import { PLATFORMS, countAccounts, platformByCode } from "@/lib/platforms";
import { errorMessage } from "@/lib/problem";
import type { ConnectDialogMode } from "../account-filters";
import { AddPublicChannelForm } from "./add-public-channel-form";

/**
 * Connect a platform from the Accounts page: the owner signs in on the platform's own page (OAuth), chooses the
 * accounts on the selection page that follows, and comes back here with the new accounts highlighted under their
 * platform. A public YouTube channel can be tracked without signing in.
 */
export function ConnectPlatformDialog({
  mode,
  onModeChange,
  onClose,
  onPublicAdded,
}: {
  mode: ConnectDialogMode;
  onModeChange: (mode: ConnectDialogMode) => void;
  onClose: () => void;
  onPublicAdded: (accountId: string) => void;
}) {
  const open = mode !== "";
  const integrations = useGetIntegrationsQuery(undefined, { skip: !open });
  const [startConnect] = useStartConnectMutation();
  const [starting, setStarting] = useState<PlatformCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byCode = new Map((integrations.data?.items ?? []).map((i) => [i.platform, i]));
  const youtube = byCode.get("YOUTUBE");

  async function onConnect(integration: Integration) {
    setError(null);
    setStarting(integration.platform);
    try {
      const { authorizationUrl } = await startConnect(integration.slug).unwrap();
      rememberConnectOrigin("/accounts");
      navigateToExternal(authorizationUrl);
    } catch (e) {
      setError(errorMessage(e as never, `${platformByCode(integration.platform).name} sign-in could not be started.`));
      setStarting(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] w-[min(94vw,36rem)] overflow-y-auto">
        {mode === "public" ? (
          <>
            <DialogHeader>
              <DialogTitle>Track a public YouTube channel</DialogTitle>
              <DialogDescription>Public statistics only, read with the YouTube API key. No sign-in needed.</DialogDescription>
            </DialogHeader>
            <AddPublicChannelForm bare onAdded={onPublicAdded} />
            <Button variant="ghost" size="sm" className="self-start" onClick={() => onModeChange("platforms")}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> All platforms
            </Button>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Connect a platform</DialogTitle>
              <DialogDescription>
                Sign in on the platform&apos;s own page and choose the accounts this dashboard may read. Access is read-only, the
                dashboard never sees your password, and you can add as many sign-ins as you need.
              </DialogDescription>
            </DialogHeader>

            <div aria-live="polite">
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
            </div>

            {integrations.isLoading ? (
              <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading platforms">
                {PLATFORMS.map((p) => (
                  <Skeleton key={p.code} className="h-16" />
                ))}
              </div>
            ) : integrations.isError ? (
              <ErrorState error={integrations.error} onRetry={integrations.refetch} title="Platforms could not be loaded" />
            ) : (
              <ul aria-label="Platforms" className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {PLATFORMS.map((meta) => {
                  const integration = byCode.get(meta.code);
                  if (!integration) return null;
                  const canConnect = integration.enabled && integration.configured && !integration.setupIssue;
                  const connected = integration.connectionCount > 0;
                  const status = !integration.configured
                    ? "Not set up on this server yet"
                    : integration.setupIssue
                      ? "Sign-in not ready on this server"
                    : connected
                      ? `${integration.connectionCount} ${meta.signInNoun}${integration.connectionCount === 1 ? "" : "s"} · ${countAccounts(meta, integration.accountCount)}`
                      : "Not connected";
                  return (
                    <li key={meta.code} className="flex flex-col gap-2 p-3">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-raised">
                          <PlatformLogo platform={meta.code} decorative className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium">{meta.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{status}</p>
                          <p className="truncate text-[11px] text-subtle-foreground">{PLATFORM_INFO[meta.code].provides.slice(0, 4).join(" · ")}</p>
                        </div>
                        <Button
                          size="sm"
                          variant={connected ? "secondary" : "default"}
                          onClick={() => onConnect(integration)}
                          loading={starting === meta.code}
                          disabled={!canConnect || (starting !== null && starting !== meta.code)}
                          aria-label={connected ? `Add another ${meta.signInNoun}` : `Connect ${meta.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          {connected ? "Add sign-in" : "Connect"}
                        </Button>
                      </div>
                      {meta.code === "FACEBOOK" && canConnect ? (
                        <p className="flex flex-wrap items-center gap-2 pl-12 text-xs text-muted-foreground">
                          Pages of a business portfolio, one at a time:
                          <SystemUserConnect size="xs" origin="/accounts" />
                        </p>
                      ) : null}
                      {integration.configured && integration.setupIssue ? (
                        <p className="pl-12 text-xs text-warning">{integration.setupIssue}</p>
                      ) : null}
                      {meta.code === "TIKTOK" && canConnect ? (
                        <p className="pl-12 text-xs text-muted-foreground">
                          TikTok adds the account signed in on tiktok.com, one per sign-in.
                          {connected ? " To add another account, switch accounts there or use a private window first." : ""}
                        </p>
                      ) : null}
                      {meta.code === "YOUTUBE" && youtube?.supportsPublicAccess && youtube.publicAccessConfigured ? (
                        <p className="pl-12 text-xs text-muted-foreground">
                          Not your channel?{" "}
                          <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline" onClick={() => onModeChange("public")}>
                            <Eye className="h-3 w-3" aria-hidden="true" /> Track a public channel
                          </button>
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="text-xs text-muted-foreground">
              Reconnect or disconnect a sign-in, or see what each platform collects, on{" "}
              <Link href="/platforms" className="font-medium text-primary hover:underline" onClick={onClose}>
                Connected platforms
              </Link>
              .
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
