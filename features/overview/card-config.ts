import type { PlatformCode } from "@/lib/api-types";

export interface CardMetric {
  code: string;
  label: string;
  /** Short clarification shown under the label (e.g. Meta's renamed metrics). */
  note?: string;
}

export interface PlatformCardConfig {
  main: CardMetric;
  secondary: CardMetric[];
  /** Platform analytics page. */
  href: string;
}

/** What each platform card shows. Codes are metric catalogue codes; nothing here is computed across platforms. */
export const PLATFORM_CARDS: Record<PlatformCode, PlatformCardConfig> = {
  YOUTUBE: {
    main: { code: "youtube.channel.subscribers", label: "Subscribers" },
    secondary: [
      { code: "youtube.channel.total_views", label: "Lifetime views" },
      { code: "youtube.engaged_views", label: "Engaged views" },
      { code: "youtube.watch_time", label: "Watch time" },
    ],
    href: "/analytics/youtube",
  },
  FACEBOOK: {
    main: { code: "facebook.followers", label: "Followers" },
    secondary: [
      { code: "facebook.viewers", label: "Viewers", note: "Replaces reach" },
      { code: "facebook.views", label: "Views", note: "Replaces impressions" },
      { code: "facebook.post_engagements", label: "Post engagements" },
    ],
    href: "/analytics/facebook",
  },
  TIKTOK: {
    main: { code: "tiktok.followers", label: "Followers" },
    // TikTok's Display API gives current totals only; the card shows them as of TikTok's newest saved day (decision
    // #93). Video views and engagement are added up by the dashboard from the per-video counts.
    secondary: [
      { code: "tiktok.total_video_views", label: "Video views" },
      { code: "tiktok.total_engagements", label: "Engagement" },
      { code: "tiktok.public_videos", label: "Total videos" },
    ],
    href: "/analytics/tiktok",
  },
  GOOGLE_ANALYTICS: {
    main: { code: "ga4.total_users", label: "Total users" },
    secondary: [
      { code: "ga4.active_users", label: "Active users" },
      { code: "ga4.sessions", label: "Sessions" },
      { code: "ga4.engagement_rate", label: "Engagement rate" },
      { code: "ga4.key_events", label: "Key events", note: "Formerly conversions" },
    ],
    href: "/analytics/google-analytics",
  },
};

/** Every catalogue code the cards need. */
export function cardMetricCodes(platform: PlatformCode): string[] {
  const config = PLATFORM_CARDS[platform];
  return [...new Set([config.main, ...config.secondary].map((m) => m.code))];
}
