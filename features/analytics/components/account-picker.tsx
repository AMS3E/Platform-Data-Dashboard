"use client";

import { accountLabel } from "@/lib/account-label";
import type { Account } from "@/lib/api-types";
import { cn } from "@/lib/utils";

/**
 * Chooses which accounts of a platform the charts and comparison show. An empty selection means all accounts.
 */
export function AccountPicker({
  accounts,
  selected,
  noun,
  onChange,
}: {
  accounts: Account[];
  selected: string[];
  noun: string;
  onChange: (ids: string[]) => void;
}) {
  const all = selected.length === 0;
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors",
      active
        ? "border-primary bg-primary/10 text-primary"
        : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  function toggle(id: string) {
    const next = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
    // Choosing every account is the same as "All".
    onChange(next.length === accounts.length ? [] : next);
  }

  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="mb-2 text-sm font-medium">Show {noun}s</legend>
      <button type="button" className={chip(all)} aria-pressed={all} onClick={() => onChange([])}>
        All {noun}s
      </button>
      {accounts.map((account) => {
        const active = !all && selected.includes(account.id);
        return (
          <button key={account.id} type="button" className={chip(active)} aria-pressed={active} onClick={() => toggle(account.id)}>
            {accountLabel(account, accounts)}
          </button>
        );
      })}
    </fieldset>
  );
}
