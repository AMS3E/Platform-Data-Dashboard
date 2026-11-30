import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Granularity } from "@/lib/api-types";
import {
  COMPARE_MODES,
  DEFAULT_GRANULARITY,
  DEFAULT_PRESET,
  GRANULARITIES,
  LEGACY_PRESETS,
  RANGE_PRESETS,
  endOfMonth,
  endOfQuarter,
  isIsoDate,
  type CompareSetting,
  type RangePreset,
} from "@/lib/date-range";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/time-zone";

/**
 * The dashboard-wide filter, chosen in the top bar or a page's filter bar and used by every analytics view: the date
 * range (a preset, or a custom start and end) and the chart granularity, which are independent of each other, plus the
 * comparison mode. Kept per browser (localStorage) as a convenience; it never holds account data. The resolved start
 * and end dates are derived from the preset and the user's local "today" (see useDateFilters).
 */
export interface DateRangeState {
  preset: RangePreset;
  /** Custom range (inclusive, YYYY-MM-DD). */
  from: string | null;
  to: string | null;
  /** On (AUTO or a fixed mode) or off (NONE). */
  compare: CompareSetting;
  granularity: Granularity;
  /** IANA zone for "today" and every time of day shown (Asia/Phnom_Penh by default). */
  timeZone: string;
}

export const DATE_RANGE_STORAGE_KEY = "pdd.dateRange.v1";

const initialState: DateRangeState = {
  preset: DEFAULT_PRESET,
  from: null,
  to: null,
  compare: "AUTO",
  granularity: DEFAULT_GRANULARITY,
  timeZone: DEFAULT_TIME_ZONE,
};

const PRESETS = new Set<string>(RANGE_PRESETS.map((p) => p.value));
const COMPARES = new Set<string>(COMPARE_MODES.map((c) => c.value));
const GRANULARITY_VALUES = new Set<string>(GRANULARITIES.map((g) => g.value));

/** Accepts only well-formed saved state (including older versions); anything else falls back to the defaults. */
export function sanitizeDateRange(value: unknown): DateRangeState {
  if (!value || typeof value !== "object") return initialState;
  const v = value as Record<string, unknown>;
  let from = isIsoDate(v.from) ? v.from : null;
  let to = isIsoDate(v.to) ? v.to : null;
  let preset: string | null = typeof v.preset === "string" ? (LEGACY_PRESETS[v.preset] ?? v.preset) : null;
  // Earlier "calendar month" and "calendar quarter" choices become the same dates as a custom range.
  if (preset === "month" && typeof v.month === "string" && /^\d{4}-\d{2}$/.test(v.month)) {
    from = `${v.month}-01`;
    to = endOfMonth(from);
    preset = "custom";
  } else if (preset === "quarter" && typeof v.quarter === "string" && /^\d{4}-Q[1-4]$/.test(v.quarter)) {
    from = `${v.quarter.slice(0, 4)}-${String((Number(v.quarter.slice(6)) - 1) * 3 + 1).padStart(2, "0")}-01`;
    to = endOfQuarter(from);
    preset = "custom";
  }
  const valid = preset && PRESETS.has(preset) ? (preset as RangePreset) : initialState.preset;
  return {
    preset: valid === "custom" && (!from || !to) ? initialState.preset : valid,
    from,
    to,
    // Earlier versions saved the default "PREVIOUS_PERIOD"; the default is now the previous equivalent period.
    compare:
      typeof v.compare === "string" && COMPARES.has(v.compare) && v.compare !== "PREVIOUS_PERIOD"
        ? (v.compare as CompareSetting)
        : initialState.compare,
    granularity:
      typeof v.granularity === "string" && GRANULARITY_VALUES.has(v.granularity)
        ? (v.granularity as Granularity)
        : initialState.granularity,
    timeZone: isValidTimeZone(v.timeZone) ? v.timeZone : initialState.timeZone,
  };
}

const dateRangeSlice = createSlice({
  name: "dateRange",
  initialState,
  reducers: {
    presetSelected(state, action: PayloadAction<RangePreset>) {
      state.preset = action.payload;
    },
    customRangeApplied(state, action: PayloadAction<{ from: string; to: string }>) {
      state.preset = "custom";
      state.from = action.payload.from;
      state.to = action.payload.to;
    },
    compareSelected(state, action: PayloadAction<CompareSetting>) {
      state.compare = action.payload;
    },
    granularitySelected(state, action: PayloadAction<Granularity>) {
      state.granularity = action.payload;
    },
    timeZoneSelected(state, action: PayloadAction<string>) {
      if (isValidTimeZone(action.payload)) state.timeZone = action.payload;
    },
    dateRangeRestored(_state, action: PayloadAction<DateRangeState>) {
      return action.payload;
    },
  },
});

export const {
  presetSelected,
  customRangeApplied,
  compareSelected,
  granularitySelected,
  timeZoneSelected,
  dateRangeRestored,
} = dateRangeSlice.actions;
export const dateRangeReducer = dateRangeSlice.reducer;
