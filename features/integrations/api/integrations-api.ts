import { baseApi } from "@/store/base-api";
import { queryParams } from "@/store/query-params";
import type {
  AccountSelectionRequest,
  AccountSelectionResponse,
  BulkSyncResult,
  ConnectResponse,
  Connection,
  ConnectionStatus,
  DiscoveredAccount,
  Integration,
  ItemsResponse,
  PageResponse,
  PlatformCode,
  PlatformSlug,
  ProvidedTokenResponse,
} from "@/lib/api-types";

export interface ConnectionsQuery {
  platform?: PlatformCode[];
  status?: ConnectionStatus[];
  page?: number;
  size?: number;
}

export const integrationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getIntegrations: build.query<ItemsResponse<Integration>, void>({
      query: () => "/integrations",
      providesTags: ["Integration"],
    }),
    /** Creates a single-use OAuth state and returns the platform consent URL. */
    startConnect: build.mutation<ConnectResponse, PlatformSlug>({
      query: (slug) => ({ url: `/integrations/${slug}/connect`, method: "GET" }),
    }),
    /** Connects with a token created on the platform's site (Facebook: a Business system user token). */
    connectWithToken: build.mutation<ProvidedTokenResponse, { slug: PlatformSlug; accessToken: string }>({
      query: ({ slug, accessToken }) => ({ url: `/integrations/${slug}/token`, method: "POST", body: { accessToken } }),
      invalidatesTags: ["Connection", "Integration", "Account", "Discovery", "Activity", "SyncJob"],
    }),
    getConnections: build.query<PageResponse<Connection>, ConnectionsQuery | void>({
      query: (q) => ({
        url: "/platform-connections",
        params: queryParams({ platform: q?.platform, status: q?.status, page: q?.page, size: q?.size ?? 100 }),
      }),
      providesTags: (result) => [
        "Connection",
        ...(result?.items.map((c) => ({ type: "Connection" as const, id: c.id })) ?? []),
      ],
    }),
    getConnection: build.query<Connection, string>({
      query: (id) => `/platform-connections/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Connection", id }],
    }),
    reconnect: build.mutation<ConnectResponse, string>({
      query: (id) => ({ url: `/platform-connections/${id}/reconnect`, method: "POST" }),
    }),
    /** Queues a sync of every account added through one connection (one platform sign-in). */
    syncConnection: build.mutation<BulkSyncResult, string>({
      query: (id) => ({ url: `/platform-connections/${id}/sync`, method: "POST" }),
      invalidatesTags: ["SyncJob", "Activity"],
    }),
    disconnect: build.mutation<void, string>({
      query: (id) => ({ url: `/platform-connections/${id}`, method: "DELETE" }),
      invalidatesTags: ["Connection", "Integration", "Account", "Discovery", "Activity", "Analytics", "Content", "Audience", "Metrics"],
    }),
    discoverAccounts: build.query<ItemsResponse<DiscoveredAccount>, string>({
      query: (id) => `/platform-connections/${id}/accounts`,
      providesTags: (_r, _e, id) => [{ type: "Discovery", id }],
    }),
    /** One channel by @handle, URL or id, checked live against this sign-in (owned or managed). Not cached. */
    lookupChannel: build.query<DiscoveredAccount, { connectionId: string; channel: string }>({
      query: ({ connectionId, channel }) => ({ url: `/platform-connections/${connectionId}/accounts/lookup`, params: { channel } }),
      keepUnusedDataFor: 0,
    }),
    selectAccounts: build.mutation<AccountSelectionResponse, { connectionId: string; body: AccountSelectionRequest }>({
      query: ({ connectionId, body }) => ({
        url: `/platform-connections/${connectionId}/accounts/select`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { connectionId }) => [
        "Account",
        "Integration",
        "Connection",
        "SyncJob",
        "Activity",
        { type: "Discovery", id: connectionId },
      ],
    }),
  }),
});

export const {
  useGetIntegrationsQuery,
  useStartConnectMutation,
  useConnectWithTokenMutation,
  useGetConnectionsQuery,
  useGetConnectionQuery,
  useReconnectMutation,
  useSyncConnectionMutation,
  useDisconnectMutation,
  useDiscoverAccountsQuery,
  useLazyLookupChannelQuery,
  useSelectAccountsMutation,
} = integrationsApi;
