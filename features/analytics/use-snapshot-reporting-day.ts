"use client";

import { useEffect } from "react";
import { useLocalToday } from "@/hooks/use-local-today";
import { addDays } from "@/lib/date-range";
import { reportingDayOverridden, reportingDayReleased } from "@/features/filters/reporting-day-slice";
import type { AccountDetail } from "@/lib/api-types";
import { useAppDispatch } from "@/store/hooks";
import { newestSavedDay, providesCurrentTotalsOnly } from "./components/channel/current-totals";

/**
 * While the page of an account with current totals only (TikTok) is shown, the date presets end on the account's newest
 * saved day. The dashboard-wide end is the newest complete day of every platform (YouTube's runs two or three days
 * behind), which would leave out the totals TikTok gave today. Released when the page is hidden or left.
 */
export function useSnapshotReportingDay(detail: AccountDetail | undefined): void {
  const day = detail && providesCurrentTotalsOnly(detail.dataPolicy) ? newestSavedDay(detail.capabilities) : null;
  useReportingDayOverride(detail?.account.id ?? null, day);
}

/**
 * While a Google Analytics 4 property's pages are shown, the date presets end on yesterday in the property's own time
 * zone, as Google Analytics' own date ranges do ("Last 28 days" ends yesterday). The dashboard-wide end is the newest
 * complete day of every platform's time zone (the US Pacific day for YouTube and Facebook), which left out the
 * property's newest complete day. Released when the page is hidden or left.
 */
export function useGa4ReportingDay(detail: AccountDetail | undefined): void {
  const ga4 = detail?.account.platform === "GOOGLE_ANALYTICS";
  const today = useLocalToday(detail?.account.reportingTimezone ?? "UTC");
  useReportingDayOverride(ga4 ? detail!.account.id : null, ga4 ? addDays(today, -1) : null);
}

/**
 * Ends the date presets on {@code day} while the calling page is shown (nothing when {@code day} is null). The
 * {@code owner} names the page, so a page being hidden never clears the override another page set.
 */
export function useReportingDayOverride(owner: string | null, day: string | null): void {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!owner || !day) return;
    dispatch(reportingDayOverridden({ owner, day }));
    return () => {
      dispatch(reportingDayReleased(owner));
    };
  }, [dispatch, owner, day]);
}
