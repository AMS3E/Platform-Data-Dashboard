import type { PlatformCode } from "@/lib/api-types";

export interface PlatformInfo {
  description: string;
  /** Short list of what the dashboard collects. */
  provides: string[];
  /** Read-only permissions requested at sign-in (scope → plain-language meaning). */
  permissions: { scope: string; meaning: string }[];
  note?: string;
}

/** Plain-language summary of each official API integration. Scopes match what the backend requests. */
export const PLATFORM_INFO: Record<PlatformCode, PlatformInfo> = {
  YOUTUBE: {
    description: "Channel statistics, views, watch time, traffic sources and audience from the YouTube Data and YouTube Analytics APIs.",
    provides: ["Subscribers", "Views", "Watch time", "Engaged views", "Traffic sources", "Audience", "Videos"],
    permissions: [
      { scope: "youtube.readonly", meaning: "See your YouTube channel (read-only)" },
      { scope: "yt-analytics.readonly", meaning: "View YouTube Analytics reports (read-only)" },
    ],
    note: "One channel per sign-in. To add a Brand Account channel, choose it on Google's account picker when connecting again. Public channels can be tracked without signing in (public statistics only, kept for 30 days).",
  },
  FACEBOOK: {
    description: "Page followers, views, viewers, post engagement, reactions and top posts from the Meta Graph API.",
    provides: ["Followers", "Views", "Viewers", "Post engagements", "Reactions", "Posts"],
    permissions: [
      { scope: "pages_show_list", meaning: "List the Pages you manage" },
      { scope: "pages_read_engagement", meaning: "Read Page posts, comments and reactions" },
      { scope: "read_insights", meaning: "Read Page insights" },
    ],
    note: "Meta replaced impressions and reach with Views and Viewers; they are labelled as such. While the Meta app is in Development mode, only Facebook accounts with a role on the app can connect, and Page Insights need a Page with at least 100 likes.",
  },
  TIKTOK: {
    description: "Followers, likes, public videos and per-video views, likes, comments and shares from TikTok Login Kit and the Display API.",
    provides: ["Followers", "Total likes", "Public videos", "Video views", "Videos"],
    permissions: [
      { scope: "user.info.basic", meaning: "Read your profile name and avatar" },
      { scope: "user.info.profile", meaning: "Read your username and profile details" },
      { scope: "user.info.stats", meaning: "Read your follower, like and video counts" },
      { scope: "video.list", meaning: "List your public videos and their counts" },
    ],
    note: "One TikTok account per sign-in; to add another, switch accounts on tiktok.com (or use a private window) before connecting. TikTok's Display API gives current totals only, so daily trends start at the first sync and are measured by the dashboard between syncs. Until TikTok approves the app, only accounts added as target users of its sandbox can sign in.",
  },
  GOOGLE_ANALYTICS: {
    description: "Website traffic from the Google Analytics Data API: users, sessions, engagement, key events, channels, landing pages and events.",
    provides: ["Total users", "Active users", "Sessions", "Engagement rate", "Key events", "Channels", "Pages"],
    permissions: [{ scope: "analytics.readonly", meaning: "View your Google Analytics data (read-only)" }],
    note: "Unique-user and rate metrics are requested from Google Analytics for each exact period, never added up.",
  },
};
