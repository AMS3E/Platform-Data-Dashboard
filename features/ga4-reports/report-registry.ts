/**
 * The GA4 report hub's sidebar, arranged as the owner's Google Analytics shows it (owner's choice, 2026-12-02):
 * Reports snapshot and the Realtime reports at the top, then the collections "Business objectives" and "User", each
 * with topics that open and close. Every entry has its own address under the property's analytics page; Reports
 * snapshot is the property page itself. Two entries can show the same report (Pages and screens), as in Google
 * Analytics.
 */

/** What a report shows (several menu entries may show the same view). */
export type Ga4View =
  | "snapshot"
  | "realtime"
  | "realtime-pages"
  | "traffic-overview"
  | "engagement-overview"
  | "user-attributes-overview"
  | "tech-overview"
  | "demographics"
  | "pages"
  | "events"
  | "audiences"
  | "tech-details";

export interface Ga4ReportEntry {
  /** URL segment (reports/{id}); "snapshot" is the property page itself. */
  id: string;
  /** The name in the sidebar, as in Google Analytics. */
  label: string;
  /** The page heading (fuller than "Overview"). */
  title: string;
  description: string;
  view: Ga4View;
  /** Realtime reports cover the last 30 minutes and have no date range. */
  usesDateRange: boolean;
}

export interface Ga4ReportTopic {
  id: string;
  label: string;
  reports: Ga4ReportEntry[];
}

export interface Ga4ReportGroup {
  id: string;
  /** Collection heading; null for the entries at the top (Reports snapshot, Realtime). */
  label: string | null;
  reports?: Ga4ReportEntry[];
  topics?: Ga4ReportTopic[];
}

const TRAFFIC = "Understand web and/or app traffic";

export const GA4_REPORT_GROUPS: readonly Ga4ReportGroup[] = [
  {
    id: "top",
    label: null,
    reports: [
      {
        id: "snapshot",
        label: "Reports snapshot",
        title: "Reports snapshot",
        description: "Users, sessions and engagement over the period, with live breakdowns of the property.",
        view: "snapshot",
        usesDateRange: true,
      },
      {
        id: "realtime",
        label: "Realtime overview",
        title: "Realtime overview",
        description: "Active users in the last 30 and 5 minutes, by place, audience, page, event and key event.",
        view: "realtime",
        usesDateRange: false,
      },
      {
        id: "realtime-pages",
        label: "Realtime pages",
        title: "Realtime pages",
        description: "Pages and screens viewed in the last 30 minutes.",
        view: "realtime-pages",
        usesDateRange: false,
      },
    ],
  },
  {
    id: "business-objectives",
    label: "Business objectives",
    topics: [
      {
        id: "traffic",
        label: TRAFFIC,
        reports: [
          {
            id: "traffic-overview",
            label: `${TRAFFIC} overview`,
            title: `${TRAFFIC} overview`,
            description: "Users, sessions and engagement, how users found the property and where they were.",
            view: "traffic-overview",
            usesDateRange: true,
          },
          {
            id: "traffic-demographics",
            label: "Demographic details: Country",
            title: "Demographic details: Country",
            description: "Active users by country, region, city and language.",
            view: "demographics",
            usesDateRange: true,
          },
          {
            id: "traffic-pages",
            label: "Pages and screens",
            title: "Pages and screens",
            description: "Views of web pages and app screens.",
            view: "pages",
            usesDateRange: true,
          },
        ],
      },
      {
        id: "engagement",
        label: "View user engagement & retention",
        reports: [
          {
            id: "engagement-overview",
            label: "Overview",
            title: "Engagement overview",
            description: "Engagement time, views, events and how often users come back.",
            view: "engagement-overview",
            usesDateRange: true,
          },
          {
            id: "events",
            label: "Events",
            title: "Events",
            description: "Every event the property recorded.",
            view: "events",
            usesDateRange: true,
          },
          {
            id: "engagement-pages",
            label: "Pages and screens",
            title: "Pages and screens",
            description: "Views of web pages and app screens.",
            view: "pages",
            usesDateRange: true,
          },
        ],
      },
    ],
  },
  {
    id: "user",
    label: "User",
    topics: [
      {
        id: "user-attributes",
        label: "User attributes",
        reports: [
          {
            id: "user-attributes-overview",
            label: "User attributes overview",
            title: "User attributes overview",
            description: "Active users by country, city and language.",
            view: "user-attributes-overview",
            usesDateRange: true,
          },
          {
            id: "demographics",
            label: "Demographic details: Country",
            title: "Demographic details: Country",
            description: "Active users by country, region, city and language.",
            view: "demographics",
            usesDateRange: true,
          },
          {
            id: "audiences",
            label: "Audiences",
            title: "Audiences",
            description: "Audiences defined in Google Analytics and their users in this period.",
            view: "audiences",
            usesDateRange: true,
          },
        ],
      },
      {
        id: "tech",
        label: "Tech",
        reports: [
          {
            id: "tech-overview",
            label: "Overview",
            title: "Tech overview",
            description: "Platforms, operating systems, browsers, devices, screen resolutions and app versions.",
            view: "tech-overview",
            usesDateRange: true,
          },
          {
            id: "tech-details",
            label: "Tech details",
            title: "Tech details",
            description: "Browsers, devices, operating systems and app versions of the active users.",
            view: "tech-details",
            usesDateRange: true,
          },
        ],
      },
    ],
  },
];

export const SNAPSHOT_REPORT = "snapshot";

/** Every entry of a group, in menu order. */
export function groupReports(group: Ga4ReportGroup): Ga4ReportEntry[] {
  return [...(group.reports ?? []), ...(group.topics ?? []).flatMap((t) => t.reports)];
}

export function ga4Report(id: string): Ga4ReportEntry | undefined {
  for (const group of GA4_REPORT_GROUPS) {
    const found = groupReports(group).find((r) => r.id === id);
    if (found) return found;
  }
  return undefined;
}

export function ga4ReportHref(accountId: string, reportId: string): string {
  const base = `/analytics/google-analytics/${accountId}`;
  return reportId === SNAPSHOT_REPORT ? base : `${base}/reports/${reportId}`;
}
