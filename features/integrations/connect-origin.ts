"use client";

import { useSyncExternalStore } from "react";

/**
 * Where a platform sign-in was started, so the account-selection page that follows Google's, Meta's or TikTok's
 * screen can lead back there. Kept for this browser tab only (sessionStorage); when storage is unavailable the
 * selection page simply offers its default way back.
 */
const KEY = "pdd.connect.from";
const ORIGINS = ["/accounts", "/platforms"] as const;
export type ConnectOrigin = (typeof ORIGINS)[number];

export function rememberConnectOrigin(origin: ConnectOrigin): void {
  try {
    window.sessionStorage.setItem(KEY, origin);
  } catch {
    /* storage unavailable */
  }
}

function read(): ConnectOrigin | null {
  try {
    const value = window.sessionStorage.getItem(KEY);
    return (ORIGINS as readonly string[]).includes(value ?? "") ? (value as ConnectOrigin) : null;
  } catch {
    return null;
  }
}

const noSubscription = () => () => {};

/** The page the current sign-in started from; null on the server and when unknown. */
export function useConnectOrigin(): ConnectOrigin | null {
  return useSyncExternalStore(noSubscription, read, () => null);
}
