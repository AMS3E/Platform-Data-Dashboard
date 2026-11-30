"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time, updated once a minute, for render-time comparisons such as "expires in 2 days". Reading the
 * clock inside render is impure (react-hooks/purity); this store reads it outside render and re-renders subscribers.
 */
const TICK_MS = 60_000;
let now = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function tick() {
  now = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (timer === null) {
    timer = setInterval(tick, TICK_MS);
    // The module-level value may be old when the first component subscribes: refresh it right away.
    queueMicrotask(tick);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getSnapshot = () => now;

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
