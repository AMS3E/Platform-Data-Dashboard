"use client";

import Link from "next/link";
import { ArrowRight, Plug } from "lucide-react";
import { Sparkline } from "@/components/charts/sparkline";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { AccountStatusBadge } from "@/components/platform/status-badges";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";
import { StatusPill } from "@/components/ui/status-pill";
import { NotAvailable } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { missingValueReason } from "@/features/analytics/comparison";
import { ChangeIndicator } from "@/features/analytics/components/change-indicator";
import type { Account, Comparison, Integration, MetricDefinition, MetricSeries, PlatformCode } from "@/lib/api-types";
import { formatCalendarDate, formatCompact, formatMetricValue } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { PLATFORM_CARDS } from "../card-config";
import { accountLabel } from "@/lib/account-label";

function MetricValue({
  comparison,
  account,
  definition,
  size,
}: {
  comparison: Comparison | undefined;
  account: Account;
  definition: MetricDefinition | undefined;
  size: "main" | "small";
}) {
  const reason = missingValueReason(comparison, account, definition);
  if (reason) return <NotAvailable reason={reason} className={size === "main" ? "text-2xl font-semibold" : "text-sm"} />;
  const value = comparison!.current.value;
  const unit = comparison!.unit;
  const text = size === "small" && unit === "COUNT" ? formatCompact(value) : formatMetricValue(value, unit);
  return (
    <span title={formatMetricValue(value, unit)} className={cn("tabular-nums text-foreground", size === "main" ? "text-[28px] font-semibold leading-none tracking-tight" : "text-sm font-medium")}>
      {text}
    </span>
  );
}

export function PlatformSummaryCardSkeleton() {
  return (
    <Card className="flex flex-col gap-4 p-4" aria-hidden="true">
      <div className="flex items-center gap-2">
        <Skeleton className="h-6 w-6 rounded-full" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-8 w-full" />
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
      </div>
    </Card>
  );
}

export function PlatformSummaryCard({
  platform,
  integration,
  accounts,
  account,
  onSelectAccount,
  comparisons,
  definitions,
  series,
  loading,
  through,
}: {
  platform: PlatformCode;
  integration: Integration | undefined;
  accounts: Account[];
  account: Account | undefined;
  onSelectAccount: (accountId: string) => void;
  comparisons: Comparison[];
  definitions: Map<string, MetricDefinition>;
  series: MetricSeries | undefined;
  loading: boolean;
  /** Values read up to a later day than the page's range (TikTok's newest saved day, decision #93). */
  through?: string;
}) {
  const meta = platformByCode(platform);
  const config = PLATFORM_CARDS[platform];
  const headerId = `card-${meta.slug}`;

  const header = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <PlatformLogo platform={platform} decorative className="h-5 w-5" />
        <h3 id={headerId} className="text-sm font-semibold leading-tight">
          {meta.name}
        </h3>
      </div>
      {account ? (
        <AccountStatusBadge status={account.status} />
      ) : integration && !integration.configured && !integration.publicAccessConfigured ? (
        <StatusPill kind="not-available" label="Not set up" />
      ) : (
        <StatusPill kind="disconnected" label="Not connected" />
      )}
    </div>
  );

  if (!account) {
    const notSetUp = integration && !integration.configured && !integration.publicAccessConfigured;
    return (
      <Card className="flex flex-col gap-4 p-4" aria-labelledby={headerId} role="group">
        {header}
        <div className="flex flex-col gap-1">
          <p className="text-[13px] font-medium">{notSetUp ? "Not set up on this server" : `No ${meta.accountNoun} connected`}</p>
          <p className="text-xs text-muted-foreground">
            {notSetUp
              ? `An administrator needs to add the ${meta.name} app credentials first.`
              : `Connect a ${meta.name} ${meta.accountNoun} to see ${config.main.label.toLowerCase()} and trends here.`}
          </p>
        </div>
        {!notSetUp ? (
          <Link href="/platforms" className={buttonVariants({ variant: "secondary", size: "sm", className: "mt-auto self-start" })}>
            <Plug className="h-3.5 w-3.5" aria-hidden="true" /> Connect {meta.name}
          </Link>
        ) : null}
      </Card>
    );
  }

  const byCode = new Map(comparisons.map((c) => [c.metricCode, c]));
  const comparisonFor = (code: string) => byCode.get(code);
  const main = comparisonFor(config.main.code);
  const previousValue = main?.previous?.value;

  return (
    <Card className="flex flex-col gap-3 p-4" aria-labelledby={headerId} role="group">
      {header}
      {accounts.length > 1 ? (
        <Select
          aria-label={`${meta.name} ${meta.accountNoun}`}
          value={account.id}
          onChange={(e) => onSelectAccount(e.target.value)}
          className="h-7 text-xs"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {accountLabel(a, accounts)}
            </option>
          ))}
        </Select>
      ) : (
        <p className="truncate text-xs text-muted-foreground" title={account.displayName}>
          {account.displayName}
          {account.accessMode === "PUBLIC" ? " · public data" : ""}
        </p>
      )}

      {loading ? (
        <>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-full" />
        </>
      ) : (
        <>
          <div>
            <p className="mb-1.5 text-xs text-muted-foreground">
              {config.main.label}
              {through ? (
                <span title={`${meta.name} reports current totals only; its newest saved day is shown.`}>
                  {" "}· through {formatCalendarDate(through)}
                </span>
              ) : null}
            </p>
            <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
              <MetricValue comparison={main} account={account} definition={definitions.get(config.main.code)} size="main" />
              <ChangeIndicator comparison={main} />
            </div>
            <p className="mt-1 text-xs text-subtle-foreground">
              {main?.mode === "NONE"
                ? "No comparison selected"
                : previousValue !== undefined && previousValue !== null
                  ? `vs ${formatMetricValue(previousValue, main!.unit)} in the comparison period`
                  : "No value stored for the comparison period"}
            </p>
          </div>
          {(series?.points ?? []).filter((p) => p.value !== null).length >= 2 ? (
            <Sparkline points={series!.points} height={36} />
          ) : (
            <p className="flex h-9 items-center border-b border-dashed border-border text-[11px] text-subtle-foreground">
              The trend line appears once a few days of data are stored.
            </p>
          )}
        </>
      )}

      <dl className={cn("grid gap-x-3 gap-y-3 border-t border-border pt-3", config.secondary.length > 3 ? "grid-cols-2" : "grid-cols-2 2xl:grid-cols-3")}>
        {config.secondary.map((metric) => (
          <div key={metric.code} className="min-w-0">
            <dt className="truncate text-[11px] text-muted-foreground" title={metric.note ? `${metric.label} (${metric.note})` : metric.label}>
              {metric.label}
            </dt>
            <dd className="mt-0.5">
              {loading ? (
                <Skeleton className="h-4 w-12" />
              ) : (
                <MetricValue comparison={comparisonFor(metric.code)} account={account} definition={definitions.get(metric.code)} size="small" />
              )}
            </dd>
            {metric.note ? <p className="truncate text-[10px] text-subtle-foreground">{metric.note}</p> : null}
          </div>
        ))}
      </dl>

      <Link
        href={account ? `${config.href}/${account.id}` : config.href}
        className="mt-auto inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline"
      >
        Open {meta.name} analytics <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </Link>
    </Card>
  );
}
