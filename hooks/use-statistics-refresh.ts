"use client";

import { useEffect } from "react";
import { useRefreshStatisticsMutation } from "@/features/accounts/api/accounts-api";
import { useAppDispatch } from "@/store/hooks";
import { baseApi } from "@/store/base-api";

const LAST_REQUEST_KEY = "pdd.statisticsRefresh.at";
/** The backend refreshes statistics older than 15 minutes only, so asking more often would change nothing. */
const MIN_GAP_MS = 15 * 60_000;
/** The worker picks a queued job up within about 10 seconds; check for the new values after that. */
const RECHECK_AFTER_MS = [15_000, 40_000];

function readLastRequest(): number {
  try {
    return Number(sessionStorage.getItem(LAST_REQUEST_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function writeLastRequest(at: number): void {
  try {
    sessionStorage.setItem(LAST_REQUEST_KEY, String(at));
  } catch {
    // Storage blocked: the backend still limits refreshes to stale statistics.
  }
}

/**
 * When the dashboard opens (and when the tab becomes visible again), asks the backend to refresh current statistics
 * that are older than its minimum age. Nothing is fetched from YouTube during the request: jobs are queued, and once
 * they have had time to run the platform summaries are reloaded, which reloads every view of synced data when a newer
 * sync time shows up (see the sidebar).
 */
export function useStatisticsRefresh(): void {
  const [refresh] = useRefreshStatisticsMutation();
  const dispatch = useAppDispatch();

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];

    function maybeRefresh() {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - readLastRequest() < MIN_GAP_MS) return;
      writeLastRequest(now);
      refresh()
        .unwrap()
        .then((result) => {
          if (result.queued === 0) return;
          for (const delay of RECHECK_AFTER_MS) {
            timers.push(setTimeout(() => dispatch(baseApi.util.invalidateTags(["Integration", "Account"])), delay));
          }
        })
        // No permission to run syncs, or offline: the schedule still refreshes the statistics.
        .catch(() => undefined);
    }

    maybeRefresh();
    document.addEventListener("visibilitychange", maybeRefresh);
    return () => {
      document.removeEventListener("visibilitychange", maybeRefresh);
      timers.forEach(clearTimeout);
    };
  }, [refresh, dispatch]);
}
