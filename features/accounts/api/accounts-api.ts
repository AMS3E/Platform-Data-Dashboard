import { baseApi } from "@/store/base-api";
import { queryParams } from "@/store/query-params";
import type {
  Account,
  AccountDetail,
  AccountScope,
  AccountStatus,
  AccountSummary,
  AudienceResponse,
  BulkSyncResult,
  ContentItem,
  ContentSort,
  ContentType,
  Granularity,
  ItemsResponse,
  MetricSeries,
  PageResponse,
  PlatformCode,
  PublicAccountRequest,
  SyncJob,
} from "@/lib/api-types";

export interface AccountsQuery {
  platform?: PlatformCode[];
  status?: AccountStatus[];
  q?: string;
  scope?: AccountScope;
  /** Only accounts added through these connections (platform sign-ins). */
  connectionId?: string[];
  /** Only these accounts (at most 100), e.g. the ones just added. */
  id?: string[];
  page?: number;
  size?: number;
  sort?: string;
}

export interface AccountMetricsQuery {
  accountId: string;
  from: string;
  to: string;
  metrics: string[];
  granularity?: Granularity;
}

export interface AccountContentQuery {
  accountId: string;
  from: string;
  to: string;
  /** Platforms that report current totals only (TikTok) read their newest values up to this day (decision #93). */
  snapshotThrough?: string;
  contentType?: ContentType;
  q?: string;
  sort?: ContentSort;
  page?: number;
  size?: number;
  /** Only content published from this instant (inclusive) and before publishedBefore (exclusive). */
  publishedFrom?: string;
  publishedBefore?: string;
}

/** The content a query selects, summed up: how many items and each metric's sum of the items' latest values. */
export interface ContentSummary {
  items: number;
  asOf: string;
  metrics: Record<string, { total: number; items: number }>;
}

/** Content per publication day (only days with items, in the account's time zone), summed up like ContentSummary. */
export interface ContentPublished {
  asOf: string;
  days: { day: string; items: number; metrics: Record<string, { total: number; items: number }> }[];
}

export interface AudienceQuery {
  accountId: string;
  from: string;
  to: string;
}

export const accountsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAccounts: build.query<PageResponse<Account>, AccountsQuery | void>({
      query: (q) => ({
        url: "/accounts",
        params: queryParams({
          platform: q?.platform,
          status: q?.status,
          q: q?.q,
          scope: q?.scope,
          connectionId: q?.connectionId,
          id: q?.id,
          page: q?.page,
          size: q?.size ?? 20,
          sort: q?.sort,
        }),
      }),
      providesTags: (result) => [
        "Account",
        ...(result?.items.map((a) => ({ type: "Account" as const, id: a.id })) ?? []),
      ],
    }),
    /** Counts for the Accounts overview and platform cards; refreshed with every "Account" invalidation. */
    getAccountSummary: build.query<AccountSummary, void>({
      query: () => "/accounts/summary",
      providesTags: ["Account"],
    }),
    getAccount: build.query<AccountDetail, string>({
      query: (id) => `/accounts/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Account", id }],
    }),
    addPublicAccount: build.mutation<Account, PublicAccountRequest>({
      query: (body) => ({ url: "/accounts/public", method: "POST", body }),
      invalidatesTags: ["Account", "Integration", "SyncJob", "Activity", "Content"],
    }),
    removeAccount: build.mutation<void, { id: string; purgeData: boolean }>({
      query: ({ id, purgeData }) => ({ url: `/accounts/${id}`, method: "DELETE", params: { purgeData } }),
      invalidatesTags: ["Account", "Integration", "Analytics", "Discovery", "Activity", "Content", "Audience", "Metrics"],
    }),
    triggerSync: build.mutation<SyncJob, string>({
      query: (id) => ({ url: `/accounts/${id}/sync`, method: "POST" }),
      invalidatesTags: (_r, _e, id) => ["SyncJob", "Activity", { type: "Account", id }],
    }),
    /**
     * Refreshes the current statistics of one account and its videos (YouTube Data API), without its analytics:
     * 409 sync-already-running while a job is active.
     */
    refreshAccountStatistics: build.mutation<SyncJob, string>({
      query: (id) => ({ url: `/accounts/${id}/statistics/sync`, method: "POST" }),
      invalidatesTags: (_r, _e, id) => ["SyncJob", { type: "Account", id }],
    }),
    /**
     * Refreshes current statistics (YouTube) older than the server's minimum age; the backend queues jobs and
     * returns at once. Called when the dashboard opens.
     */
    refreshStatistics: build.mutation<BulkSyncResult, void>({
      query: () => ({ url: "/accounts/statistics/refresh", method: "POST" }),
    }),
    /**
     * Queues a sync of the caller's accounts: all of them, those of some platforms, or only `accountIds` (at most 500;
     * ids that are not the caller's active accounts are ignored by the server).
     */
    syncAllAccounts: build.mutation<BulkSyncResult, { platform?: PlatformCode[]; accountIds?: string[] } | void>({
      query: (q) => ({
        url: "/accounts/sync",
        method: "POST",
        params: queryParams({ platform: q?.platform }),
        body: q?.accountIds?.length ? { accountIds: q.accountIds } : undefined,
      }),
      invalidatesTags: (_r, _e, q) => [
        "SyncJob",
        "Activity",
        ...(q?.accountIds ?? []).map((id) => ({ type: "Account" as const, id })),
      ],
    }),
    getAccountMetrics: build.query<ItemsResponse<MetricSeries>, AccountMetricsQuery>({
      query: ({ accountId, from, to, metrics, granularity }) => ({
        url: `/accounts/${accountId}/metrics`,
        params: queryParams({ from, to, metrics, granularity }),
      }),
      providesTags: (_r, _e, { accountId }) => [{ type: "Metrics", id: accountId }],
    }),
    getAccountContent: build.query<PageResponse<ContentItem>, AccountContentQuery>({
      query: ({ accountId, from, to, contentType, q, sort, page, size, snapshotThrough, publishedFrom, publishedBefore }) => ({
        url: `/accounts/${accountId}/content`,
        params: queryParams({
          from,
          to,
          contentType,
          q: q || undefined,
          sort,
          page,
          size: size ?? 20,
          snapshotThrough,
          publishedFrom,
          publishedBefore,
        }),
      }),
      providesTags: (_r, _e, { accountId }) => [{ type: "Content", id: accountId }],
    }),
    getAccountContentSummary: build.query<ContentSummary, Omit<AccountContentQuery, "sort" | "page" | "size">>({
      query: ({ accountId, from, to, contentType, q, snapshotThrough, publishedFrom, publishedBefore }) => ({
        url: `/accounts/${accountId}/content/summary`,
        params: queryParams({ from, to, contentType, q: q || undefined, snapshotThrough, publishedFrom, publishedBefore }),
      }),
      providesTags: (_r, _e, { accountId }) => [{ type: "Content", id: accountId }],
    }),
    getAccountPublishedContent: build.query<ContentPublished, { accountId: string; from: string; to: string; snapshotThrough?: string }>({
      query: ({ accountId, from, to, snapshotThrough }) => ({
        url: `/accounts/${accountId}/content/published`,
        params: queryParams({ from, to, snapshotThrough }),
      }),
      providesTags: (_r, _e, { accountId }) => [{ type: "Content", id: accountId }],
    }),
    getAudience: build.query<AudienceResponse, AudienceQuery>({
      query: ({ accountId, from, to }) => ({ url: `/accounts/${accountId}/audience`, params: { from, to } }),
      providesTags: (_r, _e, { accountId }) => [{ type: "Audience", id: accountId }],
    }),
  }),
});

export const {
  useGetAccountsQuery,
  useGetAccountSummaryQuery,
  useGetAccountQuery,
  useAddPublicAccountMutation,
  useRemoveAccountMutation,
  useTriggerSyncMutation,
  useRefreshAccountStatisticsMutation,
  useRefreshStatisticsMutation,
  useSyncAllAccountsMutation,
  useGetAccountMetricsQuery,
  useGetAccountContentQuery,
  useGetAccountContentSummaryQuery,
  useGetAccountPublishedContentQuery,
  useGetAudienceQuery,
} = accountsApi;
