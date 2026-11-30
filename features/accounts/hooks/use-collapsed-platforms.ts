"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { PlatformCode } from "@/lib/api-types";

/**
 * Which platform sections of the grouped Accounts view this viewer collapsed. A per-browser convenience kept in
 * localStorage; when storage is unavailable (private mode, blocked site data) every section simply starts expanded.
 * The server render and the first client render show every section expanded (no hydration mismatch).
 */
const KEY = "pdd.accounts.collapsed";
const EMPTY = "";
const listeners = new Set<() => void>();
/** Used when storage is unavailable, so collapsing still works until the page is left. */
let memory = EMPTY;

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCollapsedPlatforms(): [ReadonlySet<PlatformCode>, (platform: PlatformCode, collapsed: boolean) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => EMPTY);
  const collapsed = new Set(raw.split(",").filter(Boolean) as PlatformCode[]);

  const setCollapsed = useCallback((platform: PlatformCode, value: boolean) => {
    const next = new Set(read().split(",").filter(Boolean));
    if (value) next.add(platform);
    else next.delete(platform);
    memory = [...next].join(",");
    try {
      window.localStorage.setItem(KEY, memory);
    } catch {
      /* storage unavailable: the in-memory choice lasts until the page is left */
    }
    listeners.forEach((listener) => listener());
  }, []);

  return [collapsed, setCollapsed];
}
