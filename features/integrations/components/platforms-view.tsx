"use client";

import { PageHeader } from "@/components/ui/page-header";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { PLATFORMS } from "@/lib/platforms";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { useGetConnectionsQuery, useGetIntegrationsQuery } from "../api/integrations-api";
import { OAuthResultBanner } from "./oauth-result-banner";
import { PlatformCard } from "./platform-card";

const ATTENTION = new Set(["NEEDS_REAUTH", "PERMISSION_MISSING", "SYNC_FAILING"]);

export function PlatformsView() {
  const integrations = useGetIntegrationsQuery();
  const connections = useGetConnectionsQuery();
  const accounts = useGetAccountsQuery({ size: 100 });

  const order = (code: string) => PLATFORMS.findIndex((p) => p.code === code);
  const items = [...(integrations.data?.items ?? [])].sort((a, b) => order(a.platform) - order(b.platform));
  const activeAccounts = (accounts.data?.items ?? []).filter((a) => a.status !== "REMOVED");

  return (
    <>
      <PageHeader
        title="Connected Platforms"
        description="Connect accounts with each platform’s official sign-in. Access tokens are stored encrypted on the server and never reach your browser."
      />
      {integrations.data ? (
        <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Platforms in use", value: items.filter((i) => i.connectionCount > 0 || i.accountCount > 0).length },
            { label: "Accounts", value: activeAccounts.length },
            { label: "Need attention", value: activeAccounts.filter((a) => ATTENTION.has(a.status)).length },
            { label: "Ready to connect", value: items.filter((i) => i.configured).length },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-border bg-surface px-4 py-3">
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <OAuthResultBanner />
      {integrations.isLoading ? (
        <CardGridSkeleton count={4} />
      ) : integrations.isError ? (
        <ErrorState error={integrations.error} onRetry={integrations.refetch} />
      ) : items.length === 0 ? (
        <EmptyState title="No platforms are available" description="The server did not return any supported platforms." />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((integration) => (
            <PlatformCard
              key={integration.platform}
              integration={integration}
              connections={(connections.data?.items ?? []).filter((c) => c.platform === integration.platform)}
              accounts={(accounts.data?.items ?? []).filter((a) => a.platform === integration.platform)}
            />
          ))}
        </div>
      )}
    </>
  );
}
