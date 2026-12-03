"use client";

import { useCallback, useMemo } from "react";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import {
  compareSelected,
  customRangeApplied,
  granularitySelected,
  presetSelected,
  timeZoneSelected,
} from "@/features/filters/date-range-slice";
import type { Account, CompareMode, Granularity } from "@/lib/api-types";
import { useLastCompleteDay, useLocalToday } from "@/hooks/use-local-today";
import {
  newestReportingDay,
  resolveCompare,
  resolveRange,
  type CompareSetting,
  type DateRange,
  type RangeOptions,
  type RangePreset,
} from "@/lib/date-range";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

export interface DateFilters {
  preset: RangePreset;
  /** The resolved, inclusive range every query uses (startDate = range.from, endDate = range.to). */
  range: DateRange;
  startDate: string;
  endDate: string;
  granularity: Granularity;
  /** The comparison every query uses (NONE when comparison is off). */
  compare: CompareMode;
  /** What the user chose: AUTO (previous equivalent period), a fixed mode, or NONE. */
  compareSetting: CompareSetting;
  /** Dashboard time zone (Settings; Asia/Phnom_Penh by default): "today" and times of day use it. Platform days
   * follow each account's reporting zone. */
  timezone: string;
  /** Today in the dashboard time zone: the latest day a custom range may end on. */
  today: string;
  /**
   * Where every preset ends: the newest day with released daily analytics among the signed-in accounts (YouTube on
   * Nov 18 morning in Phnom Penh: Nov 15), never after the newest complete reporting day (the platforms' yesterday in
   * their own reporting time zones); that complete day when no account has released daily analytics. On the page of
   * an account with current totals only (TikTok): that account's newest saved day.
   */
  reportingDay: string;
  /**
   * When the range runs up to now (it ends on the reporting day): the newest day of platforms that report current
   * totals only (TikTok; today, in UTC or locally, whichever is later). Lists that mix platforms send it so TikTok shows
   * its newest saved values (decision #93). Undefined for a range in the past.
   */
  snapshotThrough: string | undefined;
  /**
   * Today, in UTC or locally, whichever is later: the newest day any platform may have saved. Lists of one platform
   * that keeps no history (the TikTok tab of Content Performance) read their newest values up to it in every period.
   */
  latestDay: string;
  /** First stored day of any of the user's accounts (null while unknown or without data). */
  earliest: string | null;
  /** The user's accounts (not removed), for data-coverage notes. */
  accounts: Account[];
  options: RangeOptions;
  setPreset: (preset: RangePreset) => void;
  setCustomRange: (range: DateRange) => void;
  setCompare: (compare: CompareSetting) => void;
  setGranularity: (granularity: Granularity) => void;
  setTimeZone: (zone: string) => void;
}

/**
 * The dashboard-wide filter (date range, granularity and comparison mode) kept in the Redux store. Every view reads
 * it here, so the range on screen is exactly the range sent to the API, and there is one date calculation for all.
 */
export function useDateFilters(): DateFilters {
  const state = useAppSelector((s) => s.dateRange);
  const dispatch = useAppDispatch();
  const timezone = state.timeZone;
  // Moves to the next day at midnight in the dashboard time zone, also on a page left open.
  const today = useLocalToday(timezone);
  // The first stored day of any of the user's accounts tells the filter bar when a period starts before any data exists.
  const accounts = useGetAccountsQuery({ size: 100 });
  const activeAccounts = useMemo(() => (accounts.data?.items ?? []).filter((a) => a.status !== "REMOVED"), [accounts.data]);
  const earliest = useMemo(
    () =>
      activeAccounts
        .filter((a) => a.historyAvailableFrom)
        .map((a) => a.historyAvailableFrom as string)
        .sort()[0] ?? null,
    [activeAccounts],
  );

  const options = useMemo<RangeOptions>(
    () => ({ from: state.from ?? undefined, to: state.to ?? undefined }),
    [state.from, state.to],
  );
  // Presets end on the newest day with released daily analytics (decision #68, replacing #44's "yesterday"): on
  // Nov 18 morning in Phnom Penh YouTube has released up to Nov 15, so "Last 7 days" is Nov 9–15; it moves on by
  // itself when a sync stores a newer day (the accounts reload after every sync). Never after the newest complete day.
  const zones = useMemo(() => activeAccounts.map((a) => a.reportingTimezone), [activeAccounts]);
  const lastComplete = useLastCompleteDay(zones, timezone);
  const released = useMemo(
    () => activeAccounts.filter((a) => a.accessMode === "AUTHORIZED").map((a) => a.dataAvailableThrough),
    [activeAccounts],
  );
  // While the page of an account with current totals only (TikTok) is shown, presets end on that account's newest
  // saved day instead (decision #92, set by useSnapshotReportingDay), in the top bar and the page alike.
  const override = useAppSelector((s) => s.reportingDay.override);
  const reportingDay = useMemo(
    () => override?.day ?? newestReportingDay(lastComplete, released),
    [override, lastComplete, released],
  );
  const range = useMemo(() => resolveRange(state.preset, reportingDay, options), [state.preset, reportingDay, options]);
  const utcToday = useLocalToday("UTC");
  const latestDay = [today, utcToday, range.to].sort().at(-1)!;
  const snapshotThrough = range.to >= reportingDay ? latestDay : undefined;

  const setPreset = useCallback((preset: RangePreset) => dispatch(presetSelected(preset)), [dispatch]);
  const setCustomRange = useCallback((value: DateRange) => dispatch(customRangeApplied(value)), [dispatch]);
  const setCompare = useCallback((value: CompareSetting) => dispatch(compareSelected(value)), [dispatch]);
  const setGranularity = useCallback((value: Granularity) => dispatch(granularitySelected(value)), [dispatch]);
  const setTimeZone = useCallback((value: string) => dispatch(timeZoneSelected(value)), [dispatch]);

  return {
    preset: state.preset,
    range,
    startDate: range.from,
    endDate: range.to,
    granularity: state.granularity,
    compare: resolveCompare(state.compare, state.preset),
    compareSetting: state.compare,
    timezone,
    today,
    reportingDay,
    snapshotThrough,
    latestDay,
    earliest,
    accounts: activeAccounts,
    options,
    setPreset,
    setCustomRange,
    setCompare,
    setGranularity,
    setTimeZone,
  };
}
