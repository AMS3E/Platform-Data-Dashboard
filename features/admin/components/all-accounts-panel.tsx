"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, Select } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { PlatformLabel } from "@/components/platform/platform-logo";
import { AccessModeBadge, AccountStatusBadge } from "@/components/platform/status-badges";
import type { AccountStatus, PlatformCode } from "@/lib/api-types";
import { formatDateTime } from "@/lib/format";
import { PLATFORMS } from "@/lib/platforms";
import { useAppSelector } from "@/store/hooks";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";

const STATUSES: { value: AccountStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "NEEDS_REAUTH", label: "Needs reconnect" },
  { value: "PERMISSION_MISSING", label: "Permission missing" },
  { value: "SYNC_FAILING", label: "Sync failing" },
  { value: "PAUSED", label: "Paused" },
];

/**
 * Every user's platform accounts (metadata and sync health only). Administrators cannot open other users'
 * analytics: the API reports those as not found, so only the administrator's own accounts are linked.
 */
export function AllAccountsPanel() {
  const currentUserId = useAppSelector((s) => s.auth.user?.id);
  const [q, setQ] = useState("");
  const [platform, setPlatform] = useState<PlatformCode | "">("");
  const [status, setStatus] = useState<AccountStatus | "">("");
  const [page, setPage] = useState(0);
  const accounts = useGetAccountsQuery({
    scope: "ALL",
    q: q.trim() || undefined,
    platform: platform ? [platform] : undefined,
    status: status ? [status] : undefined,
    page,
  });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        All connected accounts of every user, with their sync health. Analytics stay private to each account&apos;s
        owner.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Search accounts" className="w-64">
          {(p) => (
            <Input
              {...p}
              type="search"
              placeholder="Account name or handle"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
          )}
        </Field>
        <Field label="Platform" className="w-48">
          {(p) => (
            <Select
              {...p}
              value={platform}
              onChange={(e) => {
                setPlatform(e.target.value as PlatformCode | "");
                setPage(0);
              }}
            >
              <option value="">All platforms</option>
              {PLATFORMS.map((meta) => (
                <option key={meta.code} value={meta.code}>
                  {meta.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status" className="w-48">
          {(p) => (
            <Select
              {...p}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as AccountStatus | "");
                setPage(0);
              }}
            >
              <option value="">Any status</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {accounts.isLoading ? (
        <Skeleton className="h-64" />
      ) : accounts.isError ? (
        <ErrorState error={accounts.error} onRetry={accounts.refetch} />
      ) : (accounts.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No accounts found" description="No user has connected an account that matches these filters." />
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Access</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last successful sync</TableHead>
                  <TableHead>Added</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.data!.items.map((account) => {
                  const own = account.owner?.id === currentUserId;
                  return (
                    <TableRow key={account.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} />
                          <div>
                            {own ? (
                              <Link href={`/accounts/${account.id}`} className="font-medium hover:underline">
                                {account.displayName}
                              </Link>
                            ) : (
                              <span className="font-medium">{account.displayName}</span>
                            )}
                            {account.handle ? <p className="text-xs text-muted-foreground">{account.handle}</p> : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <PlatformLabel platform={account.platform} />
                      </TableCell>
                      <TableCell>
                        {account.owner ? (
                          <>
                            <p className="font-medium">
                              {account.owner.displayName}
                              {own ? <span className="ml-1 text-xs text-muted-foreground">(you)</span> : null}
                            </p>
                            <p className="text-xs text-muted-foreground">{account.owner.email}</p>
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">Unknown</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <AccessModeBadge mode={account.accessMode} />
                      </TableCell>
                      <TableCell>
                        <AccountStatusBadge status={account.status} />
                        {account.statusReason ? (
                          <p className="mt-1 max-w-[16rem] text-xs text-muted-foreground">{account.statusReason}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(account.lastSuccessfulSyncAt)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(account.createdAt)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Pagination page={accounts.data?.page} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
