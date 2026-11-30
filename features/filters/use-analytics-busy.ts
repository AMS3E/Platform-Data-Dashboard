"use client";

import { useAppSelector } from "@/store/hooks";
import { baseApi } from "@/store/base-api";

/**
 * True while any API query is loading or refreshing (for example after the date range or granularity changed).
 * RTK Query keys each request by its arguments, so a slow answer for an earlier range never replaces the newer one.
 */
export function useAnalyticsBusy(): boolean {
  return useAppSelector((state) =>
    Object.values(state[baseApi.reducerPath].queries).some((query) => query?.status === "pending"),
  );
}
