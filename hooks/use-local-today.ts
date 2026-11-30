"use client";

import { useCallback, useSyncExternalStore } from "react";
import { lastCompleteDay, localToday } from "@/lib/date-range";

/**
 * Today's date (YYYY-MM-DD) in a time zone, which moves to the next day at midnight even on a page left open.
 * The clock is checked once a minute and when the tab becomes visible again (browsers throttle timers in hidden tabs);
 * components re-render only when the date changes, not on every check.
 */
const CHECK_MS = 60_000;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

function onVisibilityChange() {
  if (document.visibilityState === "visible") notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (timer === null) {
    timer = setInterval(notify, CHECK_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}

export function useLocalToday(zone: string): string {
  const getSnapshot = useCallback(() => localToday(new Date(), zone), [zone]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * The newest complete reporting day of the given platform time zones ({@link lastCompleteDay}); it moves on when a day
 * ends in those zones (YouTube's at 3:00 PM in Phnom Penh, 2:00 PM in US summer time), also on a page left open.
 */
export function useLastCompleteDay(zones: string[], fallbackZone: string): string {
  const key = [...new Set(zones)].sort().join(",");
  const getSnapshot = useCallback(
    () => lastCompleteDay(key ? key.split(",") : [], fallbackZone, new Date()),
    [key, fallbackZone],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
