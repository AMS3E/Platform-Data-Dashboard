import { baseApi } from "@/store/base-api";
import { queryParams } from "@/store/query-params";
import type { AccountScope, PageResponse, SyncJob, SyncJobDetail, SyncStatus } from "@/lib/api-types";

export interface SyncJobsQuery {
  accountId?: string;
  status?: SyncStatus[];
  scope?: AccountScope;
  page?: number;
  size?: number;
}

export const syncApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSyncJobs: build.query<PageResponse<SyncJob>, SyncJobsQuery | void>({
      query: (q) => ({
        url: "/sync-jobs",
        params: queryParams({
          accountId: q?.accountId,
          status: q?.status,
          scope: q?.scope,
          page: q?.page,
          size: q?.size ?? 20,
          sort: "createdAt,desc",
        }),
      }),
      providesTags: ["SyncJob"],
    }),
    getSyncJob: build.query<SyncJobDetail, string>({
      query: (id) => `/sync-jobs/${id}`,
      providesTags: (_r, _e, id) => [{ type: "SyncJob", id }],
    }),
  }),
});

export const { useGetSyncJobsQuery, useGetSyncJobQuery } = syncApi;
