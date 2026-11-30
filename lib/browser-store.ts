"use client";

import { useSyncExternalStore } from "react";
import { currentTheme, type Theme } from "./theme";

/**
 * Per-browser conveniences (sidebar collapsed, notifications last opened, theme) read through
 * useSyncExternalStore, so they render consistently during hydration and update every subscriber.
 * Storage can be unavailable (private mode, blocked site data); values then fall back to their defaults.
 */
const STORAGE_EVENT = "pdd-storage";
export const THEME_EVENT = "pdd-theme";

function subscribeStorage(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(STORAGE_EVENT));
}

export function useStoredValue(key: string): string | null {
  return useSyncExternalStore(
    subscribeStorage,
    () => readStored(key),
    () => null,
  );
}

function subscribeTheme(callback: () => void): () => void {
  window.addEventListener(THEME_EVENT, callback);
  return () => window.removeEventListener(THEME_EVENT, callback);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, currentTheme, () => "dark");
}
