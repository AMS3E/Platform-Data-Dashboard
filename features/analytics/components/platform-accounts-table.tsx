"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { AccessModeBadge, AccountStatusBadge } from "@/components/platform/status-badges";
import type { Account, Comparison, MetricDefinition, PlatformCode } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { EM_DASH, formatMetricValue, formatPercentChange } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";

const MAX_METRIC_COLUMNS = 4;

/** Change shown next to a value; omitted when the platform or the data does not allow a change value. */
function Change({ comparison }: { comparison: Comparison }) {
  const value = comparison.percentChange;
  if (value === null) {
    return comparison.platform === "YOUTUBE" && comparison.changeSuppressedReason ? (
      <span className="block text-xs text-muted-foreground" title={comparison.changeSuppressedReason}>
        change not shown
      </span>
    ) : null;
  }
  return (
    <span className={cn("block text-xs", value > 0 ? "text-success" : value < 0 ? "text-danger" : "text-muted-foreground")}>
      {formatPercentChange(value)}
    </span>
  );
}

/**
 * The accounts of ONE platform with their headline numbers for the selected period. Each account opens its own
 * analytics page. Values are never added up across accounts or platforms.
 */
export function PlatformAccountsTable({
  platform,
  accounts,
  kpis,
  definitions,
  updating = false,
}: {
  platform: PlatformCode;
  accounts: Account[];
  kpis: Comparison[];
  definitions: Map<string, MetricDefinition>;
  /** A new date range is loading: the figures shown are still the previous range's. */
  updating?: boolean;
}) {
  const meta = platformByCode(platform);
  const metricCodes: string[] = [];
  for (const kpi of kpis) {
    if (!metricCodes.includes(kpi.metricCode)) metricCodes.push(kpi.metricCode);
  }
  const columns = metricCodes.slice(0, MAX_METRIC_COLUMNS);
  const byAccount = new Map<string, Map<string, Comparison>>();
  for (const kpi of kpis) {
    if (!kpi.accountId) continue;
    const row = byAccount.get(kpi.accountId) ?? new Map<string, Comparison>();
    row.set(kpi.metricCode, kpi);
    byAccount.set(kpi.accountId, row);
  }

  return (
    <TableContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="capitalize">{meta.accountNoun}</TableHead>
            {columns.map((code) => (
              <TableHead key={code} className="text-right">
                {definitions.get(code)?.displayName ?? code}
              </TableHead>
            ))}
            <TableHead>Status</TableHead>
            <TableHead className="w-8">
              <span className="sr-only">Open</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody aria-busy={updating || undefined} className={updating ? "opacity-50 transition-opacity" : undefined}>
          {accounts.map((account) => {
            const values = byAccount.get(account.id);
            const href = `/analytics/${meta.slug}/${account.id}`;
            return (
              <TableRow key={account.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} />
                    <div>
                      <Link href={href} className="font-medium hover:underline">
                        {account.displayName}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        {account.handle ? <span>{account.handle}</span> : null}
                        <AccessModeBadge mode={account.accessMode} />
                      </div>
                    </div>
                  </div>
                </TableCell>
                {columns.map((code) => {
                  const comparison = values?.get(code);
                  return (
                    <TableCell key={code} className="text-right tabular-nums">
                      {comparison ? (
                        <>
                          {formatMetricValue(comparison.current.value, comparison.unit)}
                          <Change comparison={comparison} />
                        </>
                      ) : (
                        <span className="text-muted-foreground">{EM_DASH}</span>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell>
                  <AccountStatusBadge status={account.status} />
                </TableCell>
                <TableCell>
                  <Link href={href} aria-label={`Open ${account.displayName} analytics`} className="text-muted-foreground hover:text-foreground">
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
