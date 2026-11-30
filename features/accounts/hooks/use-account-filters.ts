"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { type AccountFilters, LIST_KEYS, parseFilters, serializeFilters } from "../account-filters";

/**
 * The Accounts page filters, read from and written to the URL. Writes use `history.replaceState`, which Next.js
 * integrates with `useSearchParams` (no server round trip, no history entry per keystroke). A change to what is
 * listed goes back to the first page; opening an account's details keeps the page. Query parameters this page
 * doesn't own are kept.
 */
export function useAccountFilters(): [AccountFilters, (patch: Partial<AccountFilters>) => void] {
  const params = useSearchParams();
  const pathname = usePathname();
  const filters = useMemo(() => parseFilters(params ? new URLSearchParams(params.toString()) : null), [params]);

  const update = useCallback(
    (patch: Partial<AccountFilters>) => {
      const resetsPage = LIST_KEYS.some((key) => key in patch && patch[key] !== filters[key]);
      const page = "page" in patch ? (patch.page ?? 0) : resetsPage ? 0 : filters.page;
      const next: AccountFilters = { ...filters, ...patch, page };
      const query = serializeFilters(next, new URLSearchParams(window.location.search));
      window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
    },
    [filters, pathname],
  );

  return [filters, update];
}
