import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/**
 * Where the date presets end while a page of an account with current totals only (TikTok) is on screen: that
 * account's newest saved day, instead of the dashboard-wide newest complete reporting day (decision #92). Set by the
 * page while it is shown and released when it is hidden, so the top-bar picker and the page's filter bar show the same
 * range. Never persisted.
 */
export interface ReportingDayState {
  override: { owner: string; day: string } | null;
}

const initialState: ReportingDayState = { override: null };

const reportingDaySlice = createSlice({
  name: "reportingDay",
  initialState,
  reducers: {
    reportingDayOverridden(state, action: PayloadAction<{ owner: string; day: string }>) {
      state.override = action.payload;
    },
    /** Releases the override only when the page that set it lets go (another page may have taken it over). */
    reportingDayReleased(state, action: PayloadAction<string>) {
      if (state.override?.owner === action.payload) state.override = null;
    },
  },
});

export const { reportingDayOverridden, reportingDayReleased } = reportingDaySlice.actions;
export const reportingDayReducer = reportingDaySlice.reducer;
