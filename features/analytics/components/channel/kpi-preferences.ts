"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { PlatformCode } from "@/lib/api-types";

/**
 * The recommended card arrangement per platform: labelled rows, in order. The first row is shown larger, with a
 * trend. Chosen cards outside every row are shown in a last "More" row.
 */
export const KPI_GROUPS: Partial<Record<PlatformCode, { label: string; codes: string[] }[]>> = {
  YOUTUBE: [
    // No Impressions CTR card (decision #48): YouTube reports CTR per video only; it is shown under Top videos.
    {
      label: "Performance",
      codes: ["youtube.views", "youtube.watch_time", "youtube.impressions", "youtube.average_view_duration"],
    },
    {
      label: "Engagement",
      codes: ["youtube.engaged_views", "youtube.average_view_percentage", "youtube.likes", "youtube.comments"],
    },
    { label: "Audience", codes: ["youtube.subscribers_gained", "youtube.subscribers_lost", "youtube.channel.subscribers"] },
    { label: "Content", codes: ["youtube.channel.video_count"] },
  ],
  // Facebook Pages (decision #73). Views and Viewers replace the impressions and reach Meta retired; follower
  // countries and cities are panels under the cards ("Audience"), not cards.
  FACEBOOK: [
    { label: "Page overview", codes: ["facebook.followers", "facebook.page_likes", "facebook.follows", "facebook.unfollows"] },
    { label: "Reach & views", codes: ["facebook.views", "facebook.viewers", "facebook.page_views", "facebook.video_views"] },
    {
      label: "Engagement",
      codes: ["facebook.post_engagements", "facebook.reactions", "facebook.cta_clicks", "facebook.video_view_time"],
    },
  ],
  // TikTok Display API: current totals only, saved by the dashboard once a day (each card is the total at the end of
  // the period). Views and likes gained per day are measured between saved days and can be added in Customize.
  TIKTOK: [
    { label: "Performance", codes: ["tiktok.followers", "tiktok.total_video_views", "tiktok.total_engagements", "tiktok.total_likes"] },
    { label: "Content", codes: ["tiktok.public_videos", "tiktok.following"] },
  ],
};

/**
 * The recommended rows without the hidden cards. The first (larger) row keeps its size: a hidden card's place is
 * taken by the first card of the next rows (YouTube without impressions: Views, Watch time, Avg. view duration,
 * Engaged views).
 */
export function withoutHidden(groups: { label: string; codes: string[] }[] | undefined, hidden: Set<string>) {
  if (!groups || hidden.size === 0) return groups;
  const rows = groups.map((g) => ({ label: g.label, codes: g.codes.filter((c) => !hidden.has(c)) }));
  const missing = (groups[0]?.codes.length ?? 0) - (rows[0]?.codes.length ?? 0);
  for (let i = 0; i < missing; i++) {
    const donor = rows.slice(1).find((r) => r.codes.length > 0);
    if (!donor) break;
    rows[0]!.codes.push(donor.codes.shift()!);
  }
  return rows.filter((r) => r.codes.length > 0);
}

/** Cards of the performance overview when the user has not chosen: the recommended arrangement. */
export const DEFAULT_KPIS: Partial<Record<PlatformCode, string[]>> = Object.fromEntries(
  Object.entries(KPI_GROUPS).map(([platform, groups]) => [platform, groups.flatMap((g) => g.codes)]),
);

/** Shorter card titles (the info popover keeps the metric's full name). */
export const CARD_LABELS: Record<string, string> = {
  "youtube.average_view_duration": "Avg. view duration",
  "youtube.average_view_percentage": "Avg. viewed %",
  "youtube.channel.subscribers": "Total subscribers",
  "facebook.page_views": "Page profile views",
  "facebook.cta_clicks": "Action button clicks",
  "tiktok.video_views": "Views gained",
  "tiktok.likes": "Likes gained",
  "tiktok.total_video_views": "Video views",
  "tiktok.total_engagements": "Engagement",
  "tiktok.public_videos": "Total videos",
};

/** Columns of the period table per platform (falls back to the overview's daily metrics). */
export const TABLE_METRICS: Partial<Record<PlatformCode, string[]>> = {
  YOUTUBE: [
    "youtube.views",
    "youtube.engaged_views",
    "youtube.watch_time",
    "youtube.subscribers_gained",
    "youtube.subscribers_lost",
    "youtube.impressions",
    "youtube.average_view_duration",
    "youtube.likes",
    "youtube.comments",
    "youtube.shares",
  ],
  // Additive daily metrics only: Viewers are unique per day and cannot be totalled for a week or month.
  FACEBOOK: [
    "facebook.views",
    "facebook.post_engagements",
    "facebook.reactions",
    "facebook.page_views",
    "facebook.video_views",
    "facebook.follows",
    "facebook.unfollows",
    "facebook.cta_clicks",
    "facebook.video_view_time",
  ],
  // The totals saved each day, then the changes the dashboard measured between saved days (TikTok has no daily values
  // of its own).
  TIKTOK: [
    "tiktok.followers",
    "tiktok.total_video_views",
    "tiktok.total_engagements",
    "tiktok.total_likes",
    "tiktok.public_videos",
    "tiktok.video_views",
    "tiktok.likes",
  ],
};

/** Metrics people expect that a platform does not report per account, with the reason (shown as a card). */
/** label: the card's short line; anchor: id of the section that shows the metric another way (e.g. per video). */
export const UNSUPPORTED_KPIS: Partial<
  Record<PlatformCode, { code: string; name: string; reason: string; label?: string; anchor?: string }[]>
> = {
  // YouTube's Impressions CTR card was removed (decision #48): a card that could never show a value; each video's CTR
  // is a column under Top videos.
};

export const MAX_KPIS = 12;
// v2 (2026-11-16): everyone starts once from the recommended arrangement; earlier choices are not carried over.
const STORAGE_PREFIX = "pdd.kpis.v2.";
const CHANGE_EVENT = "pdd-kpis-change";

function read(platform: PlatformCode): string | null {
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + platform);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

/**
 * The overview cards chosen for a platform (kept per browser), limited to metrics this account can show. Unknown or
 * unavailable codes are dropped; without a saved choice the platform defaults (or the first available metrics) apply.
 */
export function useKpiSelection(
  platform: PlatformCode,
  available: string[],
): { codes: string[]; custom: boolean; save: (codes: string[]) => void; reset: () => void } {
  const saved = useSyncExternalStore(
    subscribe,
    () => read(platform),
    () => null,
  );
  const allowed = new Set([...available, ...(UNSUPPORTED_KPIS[platform] ?? []).map((u) => u.code)]);
  let parsed: string[] | null = null;
  try {
    const value = saved ? (JSON.parse(saved) as unknown) : null;
    parsed = Array.isArray(value) ? value.filter((c): c is string => typeof c === "string") : null;
  } catch {
    parsed = null;
  }
  const chosen = parsed?.filter((c) => allowed.has(c)) ?? null;
  const defaults = (DEFAULT_KPIS[platform] ?? []).filter((c) => allowed.has(c));
  // Fill up to eight cards with other available metrics when the defaults do not apply (public channels, other platforms).
  const fallback = defaults.length >= 4 ? defaults : [...defaults, ...available.filter((c) => !defaults.includes(c))].slice(0, 8);
  const codes = (chosen && chosen.length > 0 ? chosen : fallback).slice(0, MAX_KPIS);

  const write = useCallback(
    (value: string[] | null) => {
      try {
        if (value === null) window.localStorage.removeItem(STORAGE_PREFIX + platform);
        else window.localStorage.setItem(STORAGE_PREFIX + platform, JSON.stringify(value));
      } catch {
        /* storage unavailable: the choice lasts until reload */
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [platform],
  );
  return { codes, custom: !!chosen && chosen.length > 0, save: (value) => write(value.slice(0, MAX_KPIS)), reset: () => write(null) };
}
