import type { AccountStatus, AccountStatusCounts, PlatformCode, VisibleAccountStatus } from "@/lib/api-types";
import { PLATFORMS } from "@/lib/platforms";

/**
 * Accounts page filters, kept in the URL so a filtered list can be bookmarked, shared and restored with Back.
 * Defaults are left out of the URL. The page number is 1-based in the URL and 0-based in the API.
 */

/** Statuses that need the user to act: the same set as the sidebar's "needs attention" counter. */
export const ATTENTION_STATUSES = ["NEEDS_REAUTH", "PERMISSION_MISSING", "SYNC_FAILING"] as const satisfies readonly AccountStatus[];
/** Statuses fixed by reconnecting (signing in again, possibly granting more permissions). */
export const RECONNECT_STATUSES = new Set<AccountStatus>(["NEEDS_REAUTH", "PERMISSION_MISSING"]);

export type StatusFilter = "" | "attention" | VisibleAccountStatus;

export const STATUS_FILTERS: readonly { value: StatusFilter; label: string }[] = [
  { value: "", label: "Any status" },
  { value: "ACTIVE", label: "Active" },
  { value: "attention", label: "Needs attention" },
  { value: "NEEDS_REAUTH", label: "Needs reconnect" },
  { value: "PERMISSION_MISSING", label: "Permission missing" },
  { value: "SYNC_FAILING", label: "Sync failing" },
  { value: "PAUSED", label: "Paused" },
];

export type SortKey = "name-asc" | "name-desc" | "synced-desc" | "synced-asc" | "connected-desc" | "connected-asc";

export const SORTS: readonly { value: SortKey; label: string; api: string }[] = [
  { value: "name-asc", label: "Name A–Z", api: "displayName,asc" },
  { value: "name-desc", label: "Name Z–A", api: "displayName,desc" },
  { value: "synced-desc", label: "Synced: newest", api: "lastSuccessfulSyncAt,desc" },
  { value: "synced-asc", label: "Synced: oldest", api: "lastSuccessfulSyncAt,asc" },
  { value: "connected-desc", label: "Connected: newest", api: "createdAt,desc" },
  { value: "connected-asc", label: "Connected: oldest", api: "createdAt,asc" },
];

/** Sortable table columns and the sort each direction maps to. */
export const COLUMN_SORTS = {
  name: { asc: "name-asc", desc: "name-desc" },
  synced: { asc: "synced-asc", desc: "synced-desc" },
  connected: { asc: "connected-asc", desc: "connected-desc" },
} as const satisfies Record<string, { asc: SortKey; desc: SortKey }>;

export const PAGE_SIZES = [20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** Grouped: one collapsible section per platform. Table: one list of every platform's accounts. */
export type AccountsViewMode = "grouped" | "table";

export interface AccountFilters {
  q: string;
  platform: PlatformCode | "";
  status: StatusFilter;
  /** Platform sign-in (connection id): only accounts added through it. */
  signin: string;
  sort: SortKey;
  size: PageSize;
  /** 0-based. */
  page: number;
  view: AccountsViewMode;
  /** Account whose details drawer is open ("" = closed). */
  account: string;
  /** Accounts just added (after choosing them on the selection page): highlighted and listed in a notice. */
  added: string[];
  /** The "Connect platform" dialog: "" closed, "platforms" open, "public" open at the public channel form. */
  connect: ConnectDialogMode;
}

export type ConnectDialogMode = "" | "platforms" | "public";
const MAX_ADDED = 100;

export const DEFAULT_FILTERS: AccountFilters = {
  q: "",
  platform: "",
  status: "",
  signin: "",
  sort: "name-asc",
  size: 20,
  page: 0,
  view: "grouped",
  account: "",
  added: [],
  connect: "",
};

/** Changing any of these changes what is listed, so the list goes back to its first page. */
export const LIST_KEYS: readonly (keyof AccountFilters)[] = ["q", "platform", "status", "signin", "sort", "size", "view"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads filters from the URL; unknown or malformed values fall back to the defaults. */
export function parseFilters(params: URLSearchParams | null): AccountFilters {
  if (!params) return DEFAULT_FILTERS;
  const platform = params.get("platform");
  const status = params.get("status");
  const sort = params.get("sort");
  const size = Number(params.get("size"));
  const page = Number(params.get("page"));
  const signin = params.get("signin");
  const account = params.get("account");
  const connect = params.get("connect");
  const added = (params.get("added") ?? "")
    .split(",")
    .filter((id) => UUID.test(id))
    .slice(0, MAX_ADDED);
  return {
    added: [...new Set(added)],
    connect: connect === "public" ? "public" : connect ? "platforms" : "",
    view: params.get("view") === "table" ? "table" : "grouped",
    account: account && UUID.test(account) ? account : "",
    q: (params.get("q") ?? "").slice(0, 100),
    platform: PLATFORMS.some((p) => p.code === platform) ? (platform as PlatformCode) : "",
    status: STATUS_FILTERS.some((s) => s.value === status) ? (status as StatusFilter) : "",
    signin: signin && UUID.test(signin) ? signin : "",
    sort: SORTS.some((s) => s.value === sort) ? (sort as SortKey) : DEFAULT_FILTERS.sort,
    size: (PAGE_SIZES as readonly number[]).includes(size) ? (size as PageSize) : DEFAULT_FILTERS.size,
    page: Number.isInteger(page) && page > 1 ? page - 1 : 0,
  };
}

/** Writes filters as a query string, leaving defaults out ("" when everything is default). */
export function serializeFilters(filters: AccountFilters, base?: URLSearchParams): string {
  const params = new URLSearchParams(base);
  const set = (key: string, value: string, fallback: string) => {
    if (value && value !== fallback) params.set(key, value);
    else params.delete(key);
  };
  set("q", filters.q.trim(), "");
  set("platform", filters.platform, "");
  set("status", filters.status, "");
  set("signin", filters.signin, "");
  set("sort", filters.sort, DEFAULT_FILTERS.sort);
  set("size", String(filters.size), String(DEFAULT_FILTERS.size));
  set("page", filters.page > 0 ? String(filters.page + 1) : "", "");
  set("view", filters.view, DEFAULT_FILTERS.view);
  set("account", filters.account, "");
  set("added", filters.added.join(","), "");
  set("connect", filters.connect === "platforms" ? "1" : filters.connect, "");
  return params.toString();
}

/** The API statuses a status filter stands for (undefined = any). */
export function statusesFor(filter: StatusFilter): AccountStatus[] | undefined {
  if (!filter) return undefined;
  return filter === "attention" ? [...ATTENTION_STATUSES] : [filter];
}

export function apiSort(sort: SortKey): string {
  return SORTS.find((s) => s.value === sort)!.api;
}

/** Whether anything narrows the list (sort and page size don't). */
export function isFiltered(filters: AccountFilters): boolean {
  return !!filters.q.trim() || !!filters.platform || !!filters.status || !!filters.signin;
}

export function attentionCount(counts: AccountStatusCounts): number {
  return ATTENTION_STATUSES.reduce((sum, status) => sum + counts[status], 0);
}
