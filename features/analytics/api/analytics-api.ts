import { baseApi } from "@/store/base-api";
import { queryParams } from "@/store/query-params";
import type {
  ActivityItem,
  CompareMode,
  Comparison,
  ContentItem,
  ContentSort,
  ContentType,
  PageResponse,
  Granularity,
  ItemsResponse,
  MetricDefinition,
  Overview,
  PlatformCode,
  TrendResponse,
} from "@/lib/api-types";

export interface OverviewQuery {
  from: string;
  to: string;
  compare: CompareMode;
  platforms?: PlatformCode[];
  accountIds?: string[];
}

export interface TrendsQuery {
  from: string;
  to: string;
  metrics: string[];
  accountIds?: string[];
  granularity?: Granularity;
}

export interface ComparisonsQuery {
  from: string;
  to: string;
  compare: CompareMode;
  metrics?: string[];
  accountIds?: string[];
  platforms?: PlatformCode[];
}

export interface ContentQuery {
  from: string;
  to: string;
  platform?: PlatformCode;
  accountIds?: string[];
  contentType?: ContentType;
  q?: string;
  sort?: ContentSort;
  page?: number;
  size?: number;
  /** Platforms that report current totals only (TikTok) read their newest values up to this day (decision #93). */
  snapshotThrough?: string;
  /** Only content published from this instant (inclusive) and before publishedBefore (exclusive). */
  publishedFrom?: string;
  publishedBefore?: string;
}

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getOverview: build.query<Overview, OverviewQuery>({
      query: ({ from, to, compare, platforms, accountIds }) => ({
        url: "/analytics/overview",
        params: queryParams({ from, to, compare, platforms, accountIds }),
      }),
      providesTags: ["Analytics"],
    }),
    getTrends: build.query<TrendResponse, TrendsQuery>({
      query: ({ from, to, metrics, accountIds, granularity }) => ({
        url: "/analytics/trends",
        params: queryParams({ from, to, metrics, accountIds, granularity }),
      }),
      providesTags: ["Analytics"],
    }),
    getComparisons: build.query<ItemsResponse<Comparison>, ComparisonsQuery>({
      query: ({ from, to, compare, metrics, accountIds, platforms }) => ({
        url: "/analytics/comparisons",
        params: queryParams({ from, to, compare, metrics, accountIds, platforms }),
      }),
      providesTags: ["Analytics"],
    }),
    getContent: build.query<PageResponse<ContentItem>, ContentQuery>({
      query: ({ from, to, platform, accountIds, contentType, q, sort, page, size, snapshotThrough, publishedFrom, publishedBefore }) => ({
        url: "/analytics/content",
        params: queryParams({
          from,
          to,
          platform,
          accountIds,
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
      providesTags: ["Content"],
    }),
    getActivity: build.query<ItemsResponse<ActivityItem>, number | void>({
      query: (limit) => ({ url: "/activity", params: { limit: limit ?? 30 } }),
      providesTags: ["Activity"],
    }),
    getMetricDefinitions: build.query<ItemsResponse<MetricDefinition>, PlatformCode | void>({
      query: (platform) => ({ url: "/metric-definitions", params: queryParams({ platform: platform ?? undefined }) }),
      providesTags: ["MetricDefinition"],
      keepUnusedDataFor: 3600,
    }),
  }),
});

export const {
  useGetOverviewQuery,
  useGetTrendsQuery,
  useGetComparisonsQuery,
  useGetContentQuery,
  useGetActivityQuery,
  useGetMetricDefinitionsQuery,
} = analyticsApi;
