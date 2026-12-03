import type { MetricUnit, PlatformCode } from "@/lib/api-types";

export interface ContentColumn {
  code: string;
  label: string;
  /** Formatting unit; COUNT when omitted. */
  unit?: MetricUnit;
  /**
   * What the value covers: the latest recorded snapshot (default), a total for the selected period, the video's
   * lifetime as the platform reports it, or the latest single day the platform reported.
   */
  kind?: "latest" | "period" | "lifetime" | "day";
  /** Header tooltip. */
  description?: string;
  /** Only available when the owner signed in (not for publicly tracked accounts). */
  authorizedOnly?: boolean;
  /** Why a value can be missing for a signed-in account. */
  missingReason?: string;
  /**
   * A value calculated by the dashboard as the sum of these metrics of the same item, shown only when every one of
   * them is recorded (TikTok engagement: likes + comments + shares). {@code code} then names the column only.
   */
  sumOf?: string[];
}

/** Content metrics shown per platform (catalogue codes; values are the latest snapshot the platform reported). */
export const CONTENT_COLUMNS: Record<PlatformCode, ContentColumn[]> = {
  YOUTUBE: [
    { code: "youtube.video.views", label: "Views" },
    { code: "youtube.video.likes", label: "Likes" },
    { code: "youtube.video.comments", label: "Comments" },
  ],
  FACEBOOK: [
    { code: "facebook.post.views", label: "Views" },
    { code: "facebook.post.reactions", label: "Reactions" },
    { code: "facebook.post.comments", label: "Comments" },
    { code: "facebook.post.shares", label: "Shares" },
  ],
  TIKTOK: [
    { code: "tiktok.video.views", label: "Views", description: "Lifetime views of the video." },
    { code: "tiktok.video.likes", label: "Likes", description: "Lifetime likes of the video." },
    { code: "tiktok.video.comments", label: "Comments", description: "Lifetime comments on the video." },
    { code: "tiktok.video.shares", label: "Shares", description: "Lifetime shares of the video." },
    {
      code: "tiktok.video.engagement",
      label: "Engagement",
      description: "Likes + comments + shares of the video, added up by the dashboard from TikTok's counts.",
      sumOf: ["tiktok.video.likes", "tiktok.video.comments", "tiktok.video.shares"],
      missingReason: "Needs TikTok's like, comment and share counts of the video.",
    },
  ],
  GOOGLE_ANALYTICS: [
    { code: "ga4.page.views", label: "Views (28 days)" },
    { code: "ga4.page.active_users", label: "Active users (28 days)" },
  ],
};

const OWNER_ONLY = "Needs the channel owner's sign-in (YouTube Analytics).";

/**
 * YouTube videos of channels signed in by their owner: YouTube Analytics values per video beside the public counts.
 * Rates and averages are YouTube's own values; the dashboard never calculates them.
 */
export const YOUTUBE_ANALYTICS_COLUMNS: ContentColumn[] = [
  { code: "youtube.video.views", label: "Views", description: "Lifetime views (public count)." },
  {
    code: "youtube.video.period_views",
    label: "Views in period",
    kind: "period",
    authorizedOnly: true,
    description: "Views in the selected period.",
  },
  {
    code: "youtube.video.period_watch_time",
    label: "Watch time",
    unit: "MINUTES",
    kind: "period",
    authorizedOnly: true,
    description: "Watch time in the selected period.",
  },
  {
    code: "youtube.video.average_view_duration",
    label: "Avg. duration",
    unit: "SECONDS",
    kind: "lifetime",
    authorizedOnly: true,
    description: "Average view duration since the video was published, as reported by YouTube.",
    missingReason: "YouTube reports no average for a video nobody has watched.",
  },
  {
    code: "youtube.video.average_view_percentage",
    label: "Avg. % viewed",
    unit: "RATIO",
    kind: "lifetime",
    authorizedOnly: true,
    description: "Average percentage of the video watched since it was published, as reported by YouTube.",
    missingReason: "YouTube reports no average for a video nobody has watched.",
  },
  {
    code: "youtube.video.period_likes",
    label: "Likes in period",
    kind: "period",
    authorizedOnly: true,
    description: "Likes in the selected period, as YouTube Analytics reports them (likes removed in the period are subtracted).",
  },
  {
    code: "youtube.video.period_comments",
    label: "Comments in period",
    kind: "period",
    authorizedOnly: true,
    description: "Comments posted in the selected period.",
  },
  {
    code: "youtube.video.period_shares",
    label: "Shares",
    kind: "period",
    authorizedOnly: true,
    description: "Times the video was shared with YouTube's Share button in the selected period.",
  },
  {
    code: "youtube.video.period_subscribers_gained",
    label: "Subs gained",
    kind: "period",
    authorizedOnly: true,
    description: "Subscribers gained from this video in the selected period.",
  },
  {
    code: "youtube.video.period_subscribers_lost",
    label: "Subs lost",
    kind: "period",
    authorizedOnly: true,
    description: "Subscribers lost from this video in the selected period.",
  },
  {
    code: "youtube.video.period_impressions",
    label: "Impressions",
    kind: "period",
    authorizedOnly: true,
    description: "Times the thumbnail was shown on YouTube in the selected period (YouTube Reporting API).",
    missingReason:
      "No impressions reported for this period. YouTube sends them in daily report files some days later, starting 30 days before the channel was connected.",
  },
  {
    code: "youtube.video.impressions_ctr",
    label: "CTR",
    unit: "RATIO",
    kind: "day",
    authorizedOnly: true,
    description:
      "Impressions click-through rate of the latest reported day. YouTube policy does not allow the dashboard to calculate a rate over several days.",
    missingReason: "No impressions reported yet.",
  },
  { code: "youtube.video.likes", label: "Likes", description: "Lifetime likes (public count)." },
  { code: "youtube.video.comments", label: "Comments", description: "Lifetime comments (public count)." },
];

export const OWNER_ONLY_REASON = OWNER_ONLY;

/** Likes (reactions on Facebook) per platform, used where several platforms share one table. GA4 pages have none. */
export const ENGAGEMENT_COLUMN: Partial<Record<PlatformCode, ContentColumn>> = {
  YOUTUBE: { code: "youtube.video.likes", label: "likes" },
  FACEBOOK: { code: "facebook.post.reactions", label: "reactions" },
  TIKTOK: { code: "tiktok.video.likes", label: "likes" },
};
