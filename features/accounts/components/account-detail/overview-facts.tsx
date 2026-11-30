"use client";

import { useNow } from "@/hooks/use-now";
import type { AccountDetail } from "@/lib/api-types";
import { EM_DASH, formatDateTime, formatRange, formatRelativeTime, formatTimestampDate } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { timeZoneLabel } from "@/lib/time-zone";
import { CopyButton, Fact } from "./detail-card";

/** Long values take the full width on phones (two columns), one tile each from tablet width up. */
const WIDE_ON_PHONE = "col-span-2 sm:col-span-1";

/** The account's key facts at a glance. */
export function OverviewFacts({ detail }: { detail: AccountDetail }) {
  const now = useNow();
  const { account, syncStatus } = detail;
  const platform = platformByCode(account.platform).name;
  const lastSync = account.lastSuccessfulSyncAt;
  const nextSync = syncStatus.nextScheduledSyncAt;

  return (
    <section aria-label="Overview">
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Fact label="Platform ID" className={WIDE_ON_PHONE} action={<CopyButton value={account.externalAccountId} label="platform ID" />}>
          <code className="font-mono text-xs" title={account.externalAccountId}>
            {account.externalAccountId}
          </code>
        </Fact>
        <Fact label="Time zone" hint={`${platform} counts each day in this time zone; no app can change it.`}>
          {timeZoneLabel(account.reportingTimezone)}
        </Fact>
        <Fact label="Connected" hint={`Added to this dashboard ${formatDateTime(account.createdAt)}`}>
          {formatTimestampDate(account.createdAt)}
        </Fact>
        <Fact label="Last successful sync" hint={lastSync ? formatDateTime(lastSync) : undefined}>
          {lastSync ? formatRelativeTime(lastSync, now) : "Not yet"}
        </Fact>
        <Fact label="Next sync" hint={nextSync ? formatDateTime(nextSync) : undefined}>
          {syncStatus.activeJob ? "Running now" : nextSync ? formatRelativeTime(nextSync, now) : EM_DASH}
        </Fact>
        <Fact label="Data period" className={WIDE_ON_PHONE} hint="First and latest day with stored daily values">
          {account.historyAvailableFrom && account.dataAvailableThrough
            ? formatRange(account.historyAvailableFrom, account.dataAvailableThrough)
            : "Nothing stored yet"}
        </Fact>
      </dl>
    </section>
  );
}
