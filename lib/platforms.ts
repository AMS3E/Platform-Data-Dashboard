import type { AccountType, PlatformCode, PlatformSlug } from "./api-types";

export interface PlatformMeta {
  code: PlatformCode;
  slug: PlatformSlug;
  name: string;
  accountNoun: string;
  accountNounPlural: string;
  /** What one sign-in (connection) is called: the login that gives access to one or more accounts. */
  signInNoun: string;
  /**
   * The platform reports current totals only (TikTok's Display API): its history is the dashboard's daily snapshots,
   * and its newest day is today, ahead of the dashboard-wide newest complete day (decisions #92, #93).
   */
  currentTotalsOnly?: boolean;
}

export const PLATFORMS: readonly PlatformMeta[] = [
  { code: "YOUTUBE", slug: "youtube", name: "YouTube", accountNoun: "channel", accountNounPlural: "channels", signInNoun: "YouTube account" },
  { code: "FACEBOOK", slug: "facebook", name: "Facebook", accountNoun: "Page", accountNounPlural: "Pages", signInNoun: "Facebook account" },
  { code: "TIKTOK", slug: "tiktok", name: "TikTok", accountNoun: "account", accountNounPlural: "accounts", signInNoun: "TikTok account", currentTotalsOnly: true },
  { code: "GOOGLE_ANALYTICS", slug: "google-analytics", name: "Google Analytics 4", accountNoun: "property", accountNounPlural: "properties", signInNoun: "Google account" },
] as const;

export function platformByCode(code: PlatformCode): PlatformMeta {
  const meta = PLATFORMS.find((p) => p.code === code);
  if (!meta) throw new Error(`Unknown platform ${code}`);
  return meta;
}

export function platformBySlug(slug: string): PlatformMeta | undefined {
  return PLATFORMS.find((p) => p.slug === slug);
}

export function platformName(code: PlatformCode | null | undefined): string {
  return code ? platformByCode(code).name : "—";
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  FACEBOOK_PAGE: "Facebook Page",
  YOUTUBE_CHANNEL: "YouTube channel",
  TIKTOK_ACCOUNT: "TikTok account",
  GA4_PROPERTY: "GA4 property",
};

/** "1 channel", "3 properties". */
export function countAccounts(meta: PlatformMeta, count: number): string {
  return `${count} ${count === 1 ? meta.accountNoun : meta.accountNounPlural}`;
}
