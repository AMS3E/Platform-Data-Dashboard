"use client";

import { useEffect } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PlatformLogo } from "@/components/platform/platform-logo";
import type { Account } from "@/lib/api-types";
import { platformByCode } from "@/lib/platforms";
import { useGetAccountsQuery } from "../api/accounts-api";

/**
 * After accounts are chosen on the selection page: which ones were added, each opening its details. They are also
 * marked "New" in their platform's section of the list.
 */
export function AddedAccountsNotice({
  ids,
  onOpen,
  onDismiss,
}: {
  ids: string[];
  onOpen: (account: Account) => void;
  onDismiss: () => void;
}) {
  const added = useGetAccountsQuery({ id: ids, size: 100, sort: "displayName,asc" }, { skip: ids.length === 0 });
  const items = added.data?.items ?? [];
  const none = !!added.data && items.length === 0;

  // Nothing to show (removed meanwhile, or another user's link): drop the parameter quietly.
  useEffect(() => {
    if (none) onDismiss();
  }, [none, onDismiss]);

  if (ids.length === 0 || !added.data || none) return null;
  return (
    <Alert variant="success">
      <AlertTitle>
        {items.length} account{items.length === 1 ? "" : "s"} added
      </AlertTitle>
      <AlertDescription>
        <p>Each one is listed under its platform and marked New. The first sync has started; history appears as it arrives.</p>
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Accounts added">
          {items.map((account) => (
            <li key={account.id}>
              <button
                type="button"
                onClick={() => onOpen(account)}
                className="inline-flex max-w-64 items-center gap-1.5 rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-foreground hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                aria-label={`${account.displayName} (${platformByCode(account.platform).name}): show details`}
              >
                <PlatformLogo platform={account.platform} decorative className="h-3.5 w-3.5" />
                <span className="truncate">{account.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      </AlertDescription>
      <AlertAction>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Done
        </Button>
      </AlertAction>
    </Alert>
  );
}
