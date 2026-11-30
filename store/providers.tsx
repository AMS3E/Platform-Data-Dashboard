"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { setupListeners } from "@reduxjs/toolkit/query";
import {
  DATE_RANGE_STORAGE_KEY,
  dateRangeRestored,
  sanitizeDateRange,
} from "@/features/filters/date-range-slice";
import { setDisplayTimeZone } from "@/lib/time-zone";
import { makeStore } from "./store";

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => makeStore());

  // The chosen period is a per-browser convenience: restore it after mount and save it when it changes.
  // Storage can be unavailable (private mode, blocked site data); the dashboard then uses the defaults.
  // Focus and online events drive refetchOnFocus / refetchOnReconnect.
  useEffect(() => setupListeners(store.dispatch), [store]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DATE_RANGE_STORAGE_KEY);
      if (saved) store.dispatch(dateRangeRestored(sanitizeDateRange(JSON.parse(saved))));
    } catch {
      /* ignore unreadable storage */
    }
    let last = store.getState().dateRange;
    setDisplayTimeZone(last.timeZone);
    return store.subscribe(() => {
      const current = store.getState().dateRange;
      if (current === last) return;
      last = current;
      // Formatters read the zone at render time; set it before the components re-render.
      setDisplayTimeZone(current.timeZone);
      try {
        window.localStorage.setItem(DATE_RANGE_STORAGE_KEY, JSON.stringify(current));
      } catch {
        /* ignore unwritable storage */
      }
    });
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
