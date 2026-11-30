"use client";

import { CircleAlert, CircleCheck, CircleMinus, CircleX, ExternalLink, KeyRound, type LucideIcon } from "lucide-react";
import type { Ref } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useGetMetricDefinitionsQuery } from "@/features/analytics/api/analytics-api";
import { PLATFORM_INFO } from "@/features/integrations/platform-info";
import type { AccountDetail, PlatformCode } from "@/lib/api-types";
import { humanize } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { DetailCard } from "./detail-card";

/** Where an owner reviews or removes this dashboard's access on the platform itself. */
const PLATFORM_ACCESS_PAGE: Partial<Record<PlatformCode, { label: string; href: string }>> = {
  YOUTUBE: { label: "Review in your Google Account", href: "https://myaccount.google.com/connections" },
  GOOGLE_ANALYTICS: { label: "Review in your Google Account", href: "https://myaccount.google.com/connections" },
  FACEBOOK: { label: "Review in Facebook settings", href: "https://www.facebook.com/settings/?tab=business_tools" },
};

/** What the per-account access list means on each platform (it comes from the platform when the account is added). */
const ACCOUNT_ACCESS_NOTE: Partial<Record<PlatformCode, string>> = {
  FACEBOOK: "Your tasks on this Page, as Facebook reports them. Insights need ANALYZE.",
};

type ScopeState = "granted" | "missing" | "expired" | "unknown";

const SCOPE_STATE: Record<ScopeState, { label: string; Icon: LucideIcon; tone: string }> = {
  granted: { label: "Granted", Icon: CircleCheck, tone: "text-success" },
  missing: { label: "Not granted", Icon: CircleAlert, tone: "text-warning" },
  expired: { label: "Sign-in expired", Icon: CircleX, tone: "text-danger" },
  unknown: { label: "Not reported", Icon: CircleMinus, tone: "text-muted-foreground" },
};

/** Google scopes are URLs: compare and show their last part ("https://…/auth/analytics.readonly" → "analytics.readonly"). */
export function shortScope(scope: string): string {
  return scope.startsWith("https://") ? scope.slice(scope.lastIndexOf("/") + 1) : scope;
}

/**
 * Permissions as the platform reported them: each permission this dashboard asks for with its state, anything else
 * granted, the access recorded for the account itself and the metrics that need a permission.
 */
export function PermissionsCard({
  detail,
  onReconnect,
  reconnecting,
  headingRef,
}: {
  detail: AccountDetail;
  onReconnect: () => void;
  reconnecting: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const { account, connection, capabilities } = detail;
  const meta = platformByCode(account.platform);
  const definitions = useGetMetricDefinitionsQuery(account.platform);
  const names = new Map((definitions.data?.items ?? []).map((d) => [d.code, d.displayName]));
  const blocked = capabilities.filter((c) => c.state === "PERMISSION_REQUIRED");
  const accessPage = PLATFORM_ACCESS_PAGE[account.platform];

  if (account.accessMode === "PUBLIC" || !connection) {
    return (
      <DetailCard title="Permissions" headingRef={headingRef} focusId="permissions">
        <p className="text-[13px] text-muted-foreground">
          {account.accessMode === "PUBLIC"
            ? `None: public data needs no permission. The owner's permissions apply once they connect ${meta.name} and add this ${meta.accountNoun}.`
            : `The sign-in for this ${meta.accountNoun} was removed, so no permissions are in effect.`}
        </p>
      </DetailCard>
    );
  }

  const granted = new Set(connection.grantedScopes.map(shortScope));
  const missing = new Set(connection.missingScopes.map(shortScope));
  const signInBroken = connection.status === "EXPIRED" || connection.status === "REVOKED" || connection.status === "ERROR";
  const requested = PLATFORM_INFO[account.platform].permissions.map((p) => {
    const state: ScopeState = signInBroken ? "expired" : granted.has(p.scope) ? "granted" : missing.has(p.scope) ? "missing" : "unknown";
    return { ...p, state };
  });
  const others = [...granted].filter((scope) => !requested.some((p) => p.scope === scope));
  const missingCount = requested.filter((p) => p.state === "missing").length;
  const overall = signInBroken
    ? { text: "The sign-in no longer works, so none of these permissions can be used until you reconnect.", tone: "border-danger/30 bg-danger-soft" }
    : missingCount
      ? { text: `${missingCount} permission${missingCount === 1 ? " was" : "s were"} not granted: some data cannot be read.`, tone: "border-warning/30 bg-warning-soft" }
      : requested.every((p) => p.state === "granted")
        ? { text: "Every permission this dashboard asks for is granted.", tone: "border-success/30 bg-success-soft" }
        : { text: `As reported by ${meta.name} at the last sign-in.`, tone: "border-border bg-muted/40" };

  return (
    <DetailCard title="Permissions" headingRef={headingRef} focusId="permissions">
      <p role="status" className={cn("rounded-md border px-3 py-2 text-[13px]", overall.tone)}>
        {overall.text}
      </p>

      <div className="flex flex-col gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">Requested by this dashboard (read-only)</h4>
        <ul className="flex flex-col gap-1.5" aria-label="Requested permissions">
          {requested.map((p) => {
            const s = SCOPE_STATE[p.state];
            return (
              <li key={p.scope} className="flex items-start gap-2 text-[13px]">
                <s.Icon className={cn("mt-0.5 h-4 w-4 shrink-0", s.tone)} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block">{p.meaning}</span>
                  <code className="text-[11px] text-subtle-foreground">{p.scope}</code>
                </span>
                <span className={cn("shrink-0 text-xs font-medium", s.tone)}>{s.label}</span>
              </li>
            );
          })}
        </ul>
        {others.length ? (
          <p className="text-xs text-muted-foreground">
            Also granted:{" "}
            <span className="font-mono text-[11px]" aria-label="Other granted permissions">
              {others.join(", ")}
            </span>
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">Access to this {meta.accountNoun}</h4>
        {account.availablePermissions.length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={`Access to this ${meta.accountNoun}`}>
            {account.availablePermissions.map((item) => (
              <li key={item}>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {item}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px]">None reported by {meta.name}.</p>
        )}
        {ACCOUNT_ACCESS_NOTE[account.platform] ? <p className="text-xs text-muted-foreground">{ACCOUNT_ACCESS_NOTE[account.platform]}</p> : null}
      </div>

      {blocked.length ? (
        <div className="flex flex-col gap-1">
          <h4 className="text-xs font-medium text-warning">
            {blocked.length} metric{blocked.length === 1 ? "" : "s"} need{blocked.length === 1 ? "s" : ""} a permission
          </h4>
          <ul className="list-disc pl-5 text-[13px]">
            {blocked.map((c) => (
              <li key={c.metricCode}>
                {names.get(c.metricCode) ?? humanize(c.metricCode.split(".").pop() ?? c.metricCode)}
                {c.reason ? <span className="text-muted-foreground"> — {c.reason}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {account.connectionId ? (
          <Button variant="secondary" size="sm" onClick={onReconnect} loading={reconnecting}>
            {reconnecting ? null : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />} Reconnect to change permissions
          </Button>
        ) : null}
        {accessPage ? (
          <a href={accessPage.href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "link", size: "sm", className: "px-1" })}>
            {accessPage.label} <ExternalLink className="h-3 w-3" aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : null}
      </div>
    </DetailCard>
  );
}
