import { baseApi } from "@/store/base-api";
import type { Ga4Catalog, Ga4Realtime, Ga4ReportQuery, Ga4ReportResult } from "../types";

export interface Ga4ReportsArgs {
  accountId: string;
  /** Up to five reports, answered together in one Google Analytics batch request. */
  reports: Ga4ReportQuery[];
}

/**
 * Live GA4 reports of one property, read from the Data API and Admin API through the backend (which caches each
 * answer for an hour, and realtime for 30 seconds). Reports are a POST but read-only, so they are queries here.
 */
export const ga4ReportsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getGa4Catalog: build.query<Ga4Catalog, string>({
      query: (accountId) => `/accounts/${accountId}/ga4/catalog`,
      keepUnusedDataFor: 3600,
    }),
    getGa4Reports: build.query<Ga4ReportResult[], Ga4ReportsArgs>({
      query: ({ accountId, reports }) => ({ url: `/accounts/${accountId}/ga4/reports`, method: "POST", body: { reports } }),
      transformResponse: (response: { reports: Ga4ReportResult[] }) => response.reports,
      keepUnusedDataFor: 600,
    }),
    getGa4Realtime: build.query<Ga4Realtime, { accountId: string; breakdown?: string; userProperty?: string }>({
      query: ({ accountId, breakdown, userProperty }) => ({
        url: `/accounts/${accountId}/ga4/realtime`,
        params: { ...(breakdown && breakdown !== "country" ? { breakdown } : {}), ...(userProperty ? { userProperty } : {}) },
      }),
      keepUnusedDataFor: 30,
    }),
  }),
});

export const { useGetGa4CatalogQuery, useGetGa4ReportsQuery, useGetGa4RealtimeQuery } = ga4ReportsApi;
