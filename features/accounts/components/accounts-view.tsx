"use client";

import { ChevronLeft, ChevronRight, Plug, RefreshCw, SearchX } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription, type AlertVariant } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetConnectionsQuery, useReconnectMutation } from "@/features/integrations/api/integrations-api";
import { rememberConnectOrigin } from "@/features/integrations/connect-origin";
import type { Account, BulkSyncResult, PlatformCode } from "@/lib/api-types";
import { formatInteger } from "@/lib/format";
import { navigateToExternal } from "@/lib/navigation";
import { errorCode, errorMessage } from "@/lib/problem";
import {
  type AccountFilters,
  type PageSize,
  PAGE_SIZES,
  apiSort,
  isFiltered,
  statusesFor,
} from "../account-filters";
import { useGetAccountSummaryQuery, useGetAccountsQuery, useSyncAllAccountsMutation, useTriggerSyncMutation } from "../api/accounts-api";
import { useAccountFilters } from "../hooks/use-account-filters";
import { AccountDetailsDrawer } from "./account-details-drawer";
import type { DetailsSection, RowActionHandlers } from "./account-row-actions";
import { AccountsGrouped } from "./accounts-grouped";
import { AccountsOverview, PlatformTiles } from "./accounts-overview";
import { AccountsTable } from "./accounts-table";
import { AccountsToolbar } from "./accounts-toolbar";
import { AddedAccountsNotice } from "./added-accounts-notice";
import { ConnectPlatformDialog } from "./connect-platform-dialog";
import { BulkActionBar } from "./bulk-action-bar";
import { RemoveAccountDialog } from "./remove-account-dialog";

type Message = { variant: AlertVariant; text: string };

/** "Sync queued for 3 accounts · 1 already syncing · 1 needs reconnecting first." */
function bulkSyncMessage(result: BulkSyncResult): Message {
  if (result.requested === 0) return { variant: "warning", text: "None of these accounts can be synced." };
  const parts = [`Sync queued for ${result.queued} account${result.queued === 1 ? "" : "s"}`];
  if (result.alreadyRunning) parts.push(`${result.alreadyRunning} already syncing`);
  if (result.needsReauthorization) {
    parts.push(`${result.needsReauthorization} need${result.needsReauthorization === 1 ? "s" : ""} reconnecting first`);
  }
  return { variant: result.queued > 0 ? "success" : "info", text: `${parts.join(" · ")}.` };
}

/** Selection belongs to one set of filters: changing what is listed starts a new selection. */
function selectionKey(f: AccountFilters): string {
  return JSON.stringify([f.q.trim(), f.platform, f.status, f.signin]);
}

export function AccountsView() {
  const [filters, setFilters] = useAccountFilters();
  const summary = useGetAccountSummaryQuery();
  const connections = useGetConnectionsQuery();
  const grouped = filters.view === "grouped";
  const listArgs = {
    platform: filters.platform ? [filters.platform] : undefined,
    status: statusesFor(filters.status),
    q: filters.q.trim() || undefined,
    connectionId: filters.signin ? [filters.signin] : undefined,
    sort: apiSort(filters.sort),
  };
  // Table view: one page of every platform. Grouped view: each section loads its own page; this only counts matches.
  const accounts = useGetAccountsQuery(
    grouped ? { ...listArgs, page: 0, size: 1 } : { ...listArgs, page: filters.page, size: filters.size },
  );
  const [detailsSection, setDetailsSection] = useState<DetailsSection>("overview");
  const [syncingPlatform, setSyncingPlatform] = useState<PlatformCode | null>(null);

  const [triggerSync] = useTriggerSyncMutation();
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncAccounts, syncAccountsState] = useSyncAllAccountsMutation();
  const [syncAllPending, setSyncAllPending] = useState(false);
  const [reconnect, reconnectState] = useReconnectMutation();
  const [toRemove, setToRemove] = useState<Account | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const key = selectionKey(filters);
  const [selection, setSelection] = useState<{ key: string; ids: ReadonlySet<string> }>({ key, ids: new Set() });
  const selected = selection.key === key ? selection.ids : new Set<string>();

  function updateSelection(change: (ids: Set<string>) => void) {
    const next = new Set(selected);
    change(next);
    setSelection({ key, ids: next });
  }

  async function onSync(account: Account) {
    setMessage(null);
    setSyncingId(account.id);
    try {
      await triggerSync(account.id).unwrap();
      setMessage({ variant: "success", text: `Sync queued for ${account.displayName}.` });
    } catch (error) {
      const text =
        errorCode(error as never) === "sync-already-running"
          ? `A sync is already running for ${account.displayName}.`
          : errorMessage(error as never, "The sync could not be queued.");
      setMessage({ variant: "destructive", text });
    } finally {
      setSyncingId(null);
    }
  }

  async function onSyncMany(accountIds?: string[]) {
    setMessage(null);
    setSyncAllPending(!accountIds);
    try {
      const result = await syncAccounts(accountIds ? { accountIds } : undefined).unwrap();
      setMessage(bulkSyncMessage(result));
      if (accountIds) setSelection({ key, ids: new Set() });
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The sync could not be queued.") });
    } finally {
      setSyncAllPending(false);
    }
  }

  async function onSyncPlatform(platform: PlatformCode) {
    setMessage(null);
    setSyncingPlatform(platform);
    try {
      setMessage(bulkSyncMessage(await syncAccounts({ platform: [platform] }).unwrap()));
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The sync could not be queued.") });
    } finally {
      setSyncingPlatform(null);
    }
  }

  function onDetails(account: Account, section: DetailsSection = "overview") {
    setDetailsSection(section);
    setFilters({ account: account.id });
  }

  async function onReconnect(account: Account) {
    if (!account.connectionId) return;
    setMessage(null);
    try {
      const { authorizationUrl } = await reconnect(account.connectionId).unwrap();
      rememberConnectOrigin("/accounts");
      navigateToExternal(authorizationUrl);
    } catch (error) {
      setMessage({ variant: "destructive", text: errorMessage(error as never, "The reconnection could not be started.") });
    }
  }

  const page = accounts.data?.page;
  const items = accounts.data?.items ?? [];
  const filtered = isFiltered(filters);
  const handlers: RowActionHandlers = {
    onDetails,
    onSync,
    onReconnect,
    onRemove: setToRemove,
    syncingId,
    reconnectingConnectionId: reconnectState.isLoading ? (reconnectState.originalArgs ?? null) : null,
  };
  const highlighted = new Set(filters.added);
  const selectionProps = {
    selected,
    highlighted,
    onToggle: (id: string, checked: boolean) => updateSelection((ids) => (checked ? ids.add(id) : ids.delete(id))),
    onToggleAll: (ids: string[], checked: boolean) => updateSelection((set) => ids.forEach((id) => (checked ? set.add(id) : set.delete(id)))),
  };
  const openConnect = () => setFilters({ connect: "platforms" });
  const dismissAdded = useCallback(() => setFilters({ added: [] }), [setFilters]);

  // Past the last page (e.g. the last account of the last page was removed): show the new last page.
  const beyondLastPage =
    !grouped && !!page && !accounts.isFetching && items.length === 0 && filters.page > 0 && filters.page >= page.totalPages;
  useEffect(() => {
    if (beyondLastPage && page) setFilters({ page: Math.max(page.totalPages - 1, 0) });
  }, [beyondLastPage, page, setFilters]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Accounts"
        description="Pages, channels, TikTok accounts and GA4 properties connected to this dashboard. Only you can see your accounts."
        actions={
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onSyncMany()}
              loading={syncAllPending}
              disabled={!summary.data?.total || syncAccountsState.isLoading}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Sync all
            </Button>
            <Button size="sm" onClick={openConnect}>
              <Plug className="h-3.5 w-3.5" aria-hidden="true" /> Connect platform
            </Button>
          </div>
        }
      />

      <AddedAccountsNotice ids={filters.added} onOpen={(account) => onDetails(account)} onDismiss={dismissAdded} />

      <AccountsOverview
        summary={summary.data}
        loading={summary.isLoading}
        error={summary.isError}
        onRetry={summary.refetch}
        filters={filters}
        onFilter={setFilters}
      />
      <PlatformTiles summary={summary.data} loading={summary.isLoading} filters={filters} onFilter={setFilters} onConnect={openConnect} />

      <Card className="flex flex-col gap-3 p-4">
        <AccountsToolbar filters={filters} onChange={setFilters} connections={connections.data?.items ?? []} />

        <div aria-live="polite">
          {message ? (
            <Alert variant={message.variant}>
              <AlertDescription>{message.text}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        {accounts.isLoading ? (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading accounts">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : accounts.isError ? (
          <ErrorState error={accounts.error} onRetry={accounts.refetch} title="Accounts could not be loaded" />
        ) : items.length === 0 && beyondLastPage ? (
          <Skeleton className="h-12" />
        ) : items.length === 0 ? (
          !filtered ? (
            <EmptyState
              title="No accounts yet"
              description="Connect Facebook, YouTube, TikTok or Google Analytics 4 and choose the Pages, channels, accounts or properties to follow."
              icon={<Plug />}
              action={
                <Button size="sm" onClick={openConnect}>
                  <Plug className="h-3.5 w-3.5" aria-hidden="true" /> Connect platform
                </Button>
              }
            />
          ) : (
            <EmptyState
              compact
              icon={<SearchX />}
              title="No accounts match these filters"
              description="Try another search, platform or status."
              action={
                <Button variant="secondary" size="sm" onClick={() => setFilters({ q: "", platform: "", status: "", signin: "" })}>
                  Clear filters
                </Button>
              }
            />
          )
        ) : grouped ? (
          summary.data ? (
            <AccountsGrouped
              summary={summary.data}
              filters={filters}
              onFilter={setFilters}
              handlers={handlers}
              onSyncPlatform={onSyncPlatform}
              syncingPlatform={syncingPlatform}
              {...selectionProps}
            />
          ) : summary.isError ? (
            <ErrorState error={summary.error} onRetry={summary.refetch} title="Accounts could not be loaded" />
          ) : (
            <Skeleton className="h-48" />
          )
        ) : (
          <>
            <AccountsTable
              accounts={items}
              fetching={accounts.isFetching}
              sort={filters.sort}
              onSort={(sort) => setFilters({ sort })}
              handlers={handlers}
              {...selectionProps}
            />
            {page ? (
              <ListFooter
                number={page.number}
                size={filters.size}
                totalElements={page.totalElements}
                totalPages={page.totalPages}
                onPage={(p) => setFilters({ page: p })}
                onSize={(size) => setFilters({ size })}
              />
            ) : null}
          </>
        )}

        <BulkActionBar
          count={selected.size}
          onSync={() => onSyncMany([...selected])}
          onClear={() => setSelection({ key, ids: new Set() })}
          syncing={syncAccountsState.isLoading && !syncAllPending}
        />
      </Card>

      <ConnectPlatformDialog
        mode={filters.connect}
        onModeChange={(connect) => setFilters({ connect })}
        onClose={() => setFilters({ connect: "" })}
        onPublicAdded={(id) => setFilters({ connect: "", added: [...filters.added.filter((a) => a !== id), id] })}
      />

      <AccountDetailsDrawer
        accountId={filters.account}
        section={detailsSection}
        onClose={() => setFilters({ account: "" })}
        onRemove={setToRemove}
      />

      <RemoveAccountDialog
        account={toRemove}
        onClose={() => setToRemove(null)}
        onRemoved={(a) => {
          setMessage({ variant: "success", text: `${a.displayName} was removed.` });
          updateSelection((ids) => ids.delete(a.id));
          if (filters.account === a.id) setFilters({ account: "" });
        }}
      />
    </div>
  );
}

function ListFooter({
  number,
  size,
  totalElements,
  totalPages,
  onPage,
  onSize,
}: {
  number: number;
  size: PageSize;
  totalElements: number;
  totalPages: number;
  onPage: (page: number) => void;
  onSize: (size: PageSize) => void;
}) {
  const first = totalElements === 0 ? 0 : number * size + 1;
  const last = Math.min(totalElements, (number + 1) * size);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
      <span className="tabular-nums">
        {formatInteger(first)}–{formatInteger(last)} of {formatInteger(totalElements)}
      </span>
      <label className="flex items-center gap-2">
        Rows per page
        <Select value={size} onChange={(e) => onSize(Number(e.target.value) as PageSize)} className="h-7 w-24 text-[13px]">
          {PAGE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </label>
      <div className="ml-auto flex items-center gap-1.5">
        <span className="tabular-nums">
          Page {number + 1} of {Math.max(totalPages, 1)}
        </span>
        <Button variant="outline" size="icon-xs" disabled={number === 0} onClick={() => onPage(number - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon-xs" disabled={number + 1 >= totalPages} onClick={() => onPage(number + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
