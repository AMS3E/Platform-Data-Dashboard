"use client";

import type { ComponentType, ReactNode } from "react";
import { CircleCheck, CircleX, Layers, Plug, TriangleAlert } from "lucide-react";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PlatformLogo } from "@/components/platform/platform-logo";
import type { AccountSummary, PlatformCode } from "@/lib/api-types";
import { formatInteger } from "@/lib/format";
import { PLATFORMS, countAccounts } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { type AccountFilters, type StatusFilter, attentionCount } from "../account-filters";

type Tone = "neutral" | "success" | "danger" | "warning";

const TONE_ICON: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
};

/** Clickable filter tile: pressed while its filter is applied. */
function FilterTile({
  pressed,
  onClick,
  children,
  label,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-card p-3 text-left transition-colors",
        "hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        pressed && "border-primary bg-primary-soft hover:border-primary",
      )}
    >
      {children}
    </button>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  pressed,
  onClick,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: number;
  hint: string;
  tone: Tone;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <FilterTile pressed={pressed} onClick={onClick} label={`${label}: ${value}. ${pressed ? "Filter applied" : "Show these accounts"}`}>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className={cn("h-3.5 w-3.5", value > 0 ? TONE_ICON[tone] : TONE_ICON.neutral)} aria-hidden={true} />
        {label}
      </span>
      <span className="text-2xl font-semibold leading-none tabular-nums tracking-tight">{formatInteger(value)}</span>
      <span className="truncate text-[11px] text-subtle-foreground">{hint}</span>
    </FilterTile>
  );
}

function TilesSkeleton({ count, label }: { count: number; label: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-[86px] rounded-lg" />
      ))}
    </div>
  );
}

/** Total, active, failing and needing-attention counts; each tile filters the list below. */
export function AccountsOverview({
  summary,
  loading,
  error,
  onRetry,
  filters,
  onFilter,
}: {
  summary: AccountSummary | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  filters: AccountFilters;
  onFilter: (patch: Partial<AccountFilters>) => void;
}) {
  if (loading && !summary) return <TilesSkeleton count={4} label="Loading account counts" />;
  if (error && !summary) {
    return (
      <Alert variant="destructive">
        <AlertDescription>The account counts could not be loaded.</AlertDescription>
        <AlertAction>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </AlertAction>
      </Alert>
    );
  }
  if (!summary) return null;

  const attention = attentionCount(summary.byStatus);
  const reconnect = summary.byStatus.NEEDS_REAUTH + summary.byStatus.PERMISSION_MISSING;
  const toggle = (status: StatusFilter) => onFilter({ status: filters.status === status ? "" : status });

  return (
    <section aria-label="Account overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile
        icon={Layers}
        label="Total accounts"
        value={summary.total}
        hint={`Across ${summary.platforms.filter((p) => p.total > 0).length} of ${summary.platforms.length} platforms`}
        tone="neutral"
        pressed={!filters.status && !filters.platform}
        onClick={() => onFilter({ status: "", platform: "" })}
      />
      <StatTile
        icon={CircleCheck}
        label="Active"
        value={summary.byStatus.ACTIVE}
        hint="Syncing normally"
        tone="success"
        pressed={filters.status === "ACTIVE"}
        onClick={() => toggle("ACTIVE")}
      />
      <StatTile
        icon={CircleX}
        label="Sync failures"
        value={summary.byStatus.SYNC_FAILING}
        hint="Last sync failed after retries"
        tone="danger"
        pressed={filters.status === "SYNC_FAILING"}
        onClick={() => toggle("SYNC_FAILING")}
      />
      <StatTile
        icon={TriangleAlert}
        label="Needs attention"
        value={attention}
        hint={attention === 0 ? "Nothing to fix" : `${reconnect} to reconnect · ${summary.byStatus.SYNC_FAILING} failing`}
        tone="warning"
        pressed={filters.status === "attention"}
        onClick={() => toggle("attention")}
      />
    </section>
  );
}

/** One tile per platform with its account count; a tile filters the list, or opens connecting when empty. */
export function PlatformTiles({
  summary,
  loading,
  filters,
  onFilter,
  onConnect,
}: {
  summary: AccountSummary | undefined;
  loading: boolean;
  filters: AccountFilters;
  onFilter: (patch: Partial<AccountFilters>) => void;
  onConnect: () => void;
}) {
  if (loading && !summary) return <TilesSkeleton count={4} label="Loading platforms" />;
  if (!summary) return null;
  const byPlatform = new Map(summary.platforms.map((p) => [p.platform, p]));

  return (
    // One scrollable row on phones (so the list stays near the top); a grid from tablet width up.
    <section
      aria-label="Platforms"
      className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&>*]:w-40 [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto"
    >
      {PLATFORMS.map((meta) => {
        const count = byPlatform.get(meta.code);
        const total = count?.total ?? 0;
        const attention = count ? attentionCount(count.byStatus) : 0;
        if (total === 0) {
          return (
            <button
              key={meta.code}
              type="button"
              onClick={onConnect}
              aria-label={`${meta.name}: no ${meta.accountNounPlural} yet. Connect ${meta.name}`}
              className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-dashed border-border bg-card p-3 text-left transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <PlatformHeading platform={meta.code} name={meta.name} total={0} />
              <span className="inline-flex items-center gap-1 text-[11px] text-primary">
                <Plug className="h-3 w-3" aria-hidden="true" /> Connect {meta.name}
              </span>
            </button>
          );
        }
        const pressed = filters.platform === meta.code;
        return (
          <FilterTile
            key={meta.code}
            pressed={pressed}
            onClick={() => onFilter({ platform: pressed ? "" : meta.code, signin: "" })}
            label={`${meta.name}: ${countAccounts(meta, total)}${attention ? `, ${attention} need attention` : ""}. ${pressed ? "Filter applied" : "Show only these"}`}
          >
            <PlatformHeading platform={meta.code} name={meta.name} total={total} />
            <span className={cn("truncate text-[11px]", attention ? "text-warning" : "text-subtle-foreground")}>
              {attention ? `${attention} need${attention === 1 ? "s" : ""} attention` : `${countAccounts(meta, total)} · all working`}
            </span>
          </FilterTile>
        );
      })}
    </section>
  );
}

function PlatformHeading({ platform, name, total }: { platform: PlatformCode; name: string; total: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PlatformLogo platform={platform} decorative className="h-4 w-4" />
      <span className="min-w-0 truncate text-[13px] font-medium">{name}</span>
      <span className="ml-auto text-base font-semibold tabular-nums">{formatInteger(total)}</span>
    </span>
  );
}
