"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AccountAvatar } from "@/components/platform/account-avatar";
import { AccountStatusBadge } from "@/components/platform/status-badges";
import { useNow } from "@/hooks/use-now";
import type { Account } from "@/lib/api-types";
import { formatDateTime, formatRelativeTime, formatTimestampDate } from "@/lib/format";
import { ACCOUNT_TYPE_LABELS } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { COLUMN_SORTS, type SortKey } from "../account-filters";
import { AccountRowActions, type RowActionHandlers } from "./account-row-actions";

function SortHeader({
  column,
  sort,
  onSort,
  children,
  className,
  title,
}: {
  column: keyof typeof COLUMN_SORTS;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  const options = COLUMN_SORTS[column];
  const direction = sort === options.asc ? "ascending" : sort === options.desc ? "descending" : "none";
  // Names start A–Z; dates start with the newest.
  const next = direction === "none" ? (column === "name" ? options.asc : options.desc) : direction === "ascending" ? options.desc : options.asc;
  const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowUpDown;
  return (
    <TableHead aria-sort={direction} className={cn("whitespace-nowrap", className)}>
      <button
        type="button"
        onClick={() => onSort(next)}
        title={title}
        className={cn(
          "-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
          direction !== "none" && "text-foreground",
        )}
      >
        {children}
        <Icon className={cn("h-3 w-3", direction === "none" && "opacity-50")} aria-hidden="true" />
      </button>
    </TableHead>
  );
}

const NO_HIGHLIGHT: ReadonlySet<string> = new Set();

interface AccountListProps {
  /** Classes for the list's frame (e.g. no border inside a platform section). */
  className?: string;
  accounts: Account[];
  fetching: boolean;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  selected: ReadonlySet<string>;
  onToggle: (id: string, checked: boolean) => void;
  onToggleAll: (ids: string[], checked: boolean) => void;
  handlers: RowActionHandlers;
  /** Accounts just added: marked "New". */
  highlighted?: ReadonlySet<string>;
}

function NewBadge() {
  return (
    <Badge variant="default" className="shrink-0">
      New
    </Badge>
  );
}

/**
 * One page of accounts with selection and per-row actions: a table with sortable columns from tablet width up, and
 * a card list on phones (both rendered; CSS shows one, and the hidden one is out of the accessibility tree).
 */
export function AccountsTable(props: AccountListProps) {
  return (
    <>
      <div className="hidden md:block">
        <AccountRowsTable {...props} />
      </div>
      <div className="md:hidden">
        <AccountCards {...props} />
      </div>
    </>
  );
}

function selectAllState(accounts: Account[], selected: ReadonlySet<string>) {
  const ids = accounts.map((a) => a.id);
  const selectedHere = ids.filter((id) => selected.has(id)).length;
  return { ids, state: selectedHere === 0 ? false : selectedHere === ids.length ? true : ("indeterminate" as const) };
}

function AccountCards({ className, accounts, fetching, selected, onToggle, onToggleAll, handlers, highlighted = NO_HIGHLIGHT }: AccountListProps) {
  const now = useNow();
  const { ids, state } = selectAllState(accounts, selected);
  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-card", className)}>
      <label className="flex items-center gap-2.5 border-b border-border px-3 py-2 text-xs text-muted-foreground">
        <Checkbox checked={state} onCheckedChange={(checked) => onToggleAll(ids, checked === true)} />
        {state === true ? "Deselect all on this page" : "Select all on this page"}
      </label>
      <ul aria-busy={fetching || undefined} className={cn("divide-y divide-border", fetching && "opacity-60 transition-opacity")}>
        {accounts.map((account) => (
          <li
            key={account.id}
            className={cn(
              "flex items-start gap-3 p-3",
              selected.has(account.id) ? "bg-muted" : highlighted.has(account.id) && "bg-primary-soft",
            )}
          >
            <Checkbox
              className="mt-2.5"
              checked={selected.has(account.id)}
              onCheckedChange={(checked) => onToggle(account.id, checked === true)}
              aria-label={`Select ${account.displayName}`}
            />
            <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} withPlatform />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlers.onDetails(account)}
                  className="min-w-0 truncate text-left text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {account.displayName}
                </button>
                {highlighted.has(account.id) ? <NewBadge /> : null}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {ACCOUNT_TYPE_LABELS[account.accountType]} · {account.handle ?? account.externalAccountId}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <AccountStatusBadge status={account.status} />
                {account.accessMode === "PUBLIC" ? <Badge variant="info">Public</Badge> : null}
                <span>{account.lastSuccessfulSyncAt ? `Synced ${formatRelativeTime(account.lastSuccessfulSyncAt, now)}` : "Not synced yet"}</span>
              </div>
              {account.statusReason && account.status !== "ACTIVE" ? (
                <p className="text-[11px] leading-snug text-subtle-foreground">{account.statusReason}</p>
              ) : null}
            </div>
            <AccountRowActions account={account} handlers={handlers} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function AccountRowsTable({
  accounts,
  fetching,
  sort,
  onSort,
  selected,
  onToggle,
  onToggleAll,
  handlers,
  className,
  highlighted = NO_HIGHLIGHT,
}: AccountListProps) {
  const now = useNow();
  const { ids, state: allState } = selectAllState(accounts, selected);

  return (
    <TableContainer className={className}>
      {/* Fixed column widths: every platform section of the grouped view lines up. */}
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 pr-0">
              <Checkbox
                checked={allState}
                onCheckedChange={(checked) => onToggleAll(ids, checked === true)}
                aria-label={allState === true ? "Deselect all accounts on this page" : "Select all accounts on this page"}
              />
            </TableHead>
            <SortHeader column="name" sort={sort} onSort={onSort}>
              Account
            </SortHeader>
            <TableHead className="hidden w-44 2xl:table-cell">ID</TableHead>
            <TableHead className="w-36 lg:w-44">Status</TableHead>
            <SortHeader column="synced" sort={sort} onSort={onSort} title="Last successful sync" className="w-32">
              Last synced
            </SortHeader>
            <SortHeader column="connected" sort={sort} onSort={onSort} className="hidden w-32 lg:table-cell" title="Added to this dashboard">
              Connected
            </SortHeader>
            <TableHead className="w-24 text-right lg:w-36">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody aria-busy={fetching || undefined} className={fetching ? "opacity-60 transition-opacity" : undefined}>
          {accounts.map((account) => {
            const isSelected = selected.has(account.id);
            const isNew = highlighted.has(account.id);
            return (
              <TableRow key={account.id} data-state={isSelected ? "selected" : undefined} className={cn(isNew && !isSelected && "bg-primary-soft")}>
                <TableCell className="w-10 pr-0">
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={(checked) => onToggle(account.id, checked === true)}
                    aria-label={`Select ${account.displayName}`}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={account.platform} withPlatform />
                    <div className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlers.onDetails(account)}
                          className="block min-w-0 truncate text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          title={`${account.displayName} · ID ${account.externalAccountId} · show details`}
                        >
                          {account.displayName}
                        </button>
                        {isNew ? <NewBadge /> : null}
                      </span>
                      <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="truncate">
                          {ACCOUNT_TYPE_LABELS[account.accountType]} ·{" "}
                          {account.handle ?? <span className="font-mono">{account.externalAccountId}</span>}
                        </span>
                        {account.accessMode === "PUBLIC" ? (
                          <Badge variant="info" className="shrink-0" title="Public data via API key; stored for at most 30 days">
                            Public
                          </Badge>
                        ) : null}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden 2xl:table-cell">
                  <code className="block max-w-full truncate font-mono text-xs text-muted-foreground" title={account.externalAccountId}>
                    {account.externalAccountId}
                  </code>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-0.5">
                    <AccountStatusBadge status={account.status} />
                    {account.statusReason && account.status !== "ACTIVE" ? (
                      <span className="line-clamp-2 max-w-full text-[11px] leading-snug text-subtle-foreground" title={account.statusReason}>
                        {account.statusReason}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {account.lastSuccessfulSyncAt ? (
                    <time dateTime={account.lastSuccessfulSyncAt} title={formatDateTime(account.lastSuccessfulSyncAt)}>
                      {formatRelativeTime(account.lastSuccessfulSyncAt, now)}
                    </time>
                  ) : (
                    <span className="text-subtle-foreground">Not yet</span>
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  <time dateTime={account.createdAt} title={formatDateTime(account.createdAt)}>
                    {formatTimestampDate(account.createdAt)}
                  </time>
                </TableCell>
                <TableCell>
                  <AccountRowActions account={account} handlers={handlers} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
