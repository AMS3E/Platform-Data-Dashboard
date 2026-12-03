import type { Ga4View } from "./report-registry";
import type { Ga4Catalog, Ga4ReportFilter } from "./types";

/**
 * What each GA4 report shows: an overview (metric tiles that pick the chart), cards (one breakdown each, as in Google
 * Analytics' overview reports) and report tables, each with the dimensions it can be broken down by. Names are Data
 * API names, checked against every property's metadata by the backend (all standard, verified on ams.com.kh).
 */

/** A metric of a report. `ratio` is calculated here from two Data API metrics (Google offers no such metric). */
export interface Ga4MetricSpec {
  id: string;
  label: string;
  /** Data API metric; absent for a ratio. */
  apiName?: string;
  ratio?: { numerator: string; denominator: string; type: string };
  /**
   * Google reports the metric per day and adds the days up for a longer period (DAU / MAU over 31 days would read
   * 520%): a period shows the average of its days, read in a request of its own.
   */
  perDay?: boolean;
}

export interface Ga4DimensionSpec {
  apiName: string;
  label: string;
}

export interface Ga4TableSpec {
  id: string;
  title: string;
  description: string;
  dimensions: Ga4DimensionSpec[];
  metrics: Ga4MetricSpec[];
  /** Long values (page titles) take two lines. */
  wrap?: boolean;
  /** Offer the common breakdowns (country, device, channel…) after the report's own ones. */
  moreBreakdowns?: boolean;
  /** Filters from the property's settings. Null = do not query (see notApplicable). */
  filters?: (catalog: Ga4Catalog) => Ga4ReportFilter[] | null;
  /** Shown instead of the table when filters returns null. */
  notApplicable?: (catalog: Ga4Catalog) => string;
  emptyDescription?: string;
}

/** One breakdown of one metric, shown as a ranked card (the top values, the total and its change). */
export interface Ga4CardSpec {
  title: string;
  description: string;
  dimension: string;
  metric: string;
  metricLabel: string;
  /** The metric in the card's total line ("12,345 new users"). */
  noun: string;
  /** Long values (page titles) wrap to two lines. */
  wrap?: boolean;
  /** Shown when the card has no rows (otherwise a general or privacy-threshold note). */
  emptyDescription?: (catalog: Ga4Catalog | undefined) => string;
}

export interface Ga4Notice {
  title: string;
  description: string;
}

export interface Ga4ViewSpec {
  /** Metric tiles over the period (with comparison); the selected one is charted over time. */
  overview?: Ga4MetricSpec[];
  cards?: Ga4CardSpec[];
  tables?: Ga4TableSpec[];
  notice?: (catalog: Ga4Catalog) => Ga4Notice | null;
}

const m = (apiName: string, label: string): Ga4MetricSpec => ({ id: apiName, apiName, label });
const daily = (apiName: string, label: string): Ga4MetricSpec => ({ id: apiName, apiName, label, perDay: true });
const d = (apiName: string, label: string): Ga4DimensionSpec => ({ apiName, label });

const AVG_ENGAGEMENT_PER_USER: Ga4MetricSpec = {
  id: "averageEngagementTimePerActiveUser",
  label: "Average engagement time per active user",
  ratio: { numerator: "userEngagementDuration", denominator: "activeUsers", type: "TYPE_SECONDS" },
};
const AVG_ENGAGEMENT_PER_SESSION: Ga4MetricSpec = {
  id: "averageEngagementTimePerSession",
  label: "Average engagement time per session",
  ratio: { numerator: "userEngagementDuration", denominator: "sessions", type: "TYPE_SECONDS" },
};
const ENGAGED_SESSIONS_PER_USER: Ga4MetricSpec = {
  id: "engagedSessionsPerActiveUser",
  label: "Engaged sessions per active user",
  ratio: { numerator: "engagedSessions", denominator: "activeUsers", type: "TYPE_FLOAT" },
};

const ACTIVE = m("activeUsers", "Active users");
const NEW = m("newUsers", "New users");
const TOTAL_USERS = m("totalUsers", "Total users");
const SESSIONS = m("sessions", "Sessions");
const ENGAGED = m("engagedSessions", "Engaged sessions");
const RATE = m("engagementRate", "Engagement rate");
const EVENTS = m("eventCount", "Event count");
const KEY_EVENTS = m("keyEvents", "Key events");
const VIEWS = m("screenPageViews", "Views");

/** Users, engagement and key events: the columns of most breakdowns, as in Google Analytics. */
const USER_COLUMNS = [ACTIVE, NEW, ENGAGED, RATE, EVENTS, KEY_EVENTS];

const card = (dimension: string, title: string, metric = "activeUsers", metricLabel = "Active users", noun = "active users"): Ga4CardSpec => ({
  title,
  description: "",
  dimension,
  metric,
  metricLabel,
  noun,
});

/**
 * Where the active users were. No age, gender or interests (owner's choice, 2026-12-02: Google signals gives these
 * properties no such data, so those breakdowns would only be empty).
 */
const DEMOGRAPHICS_TABLE: Ga4TableSpec = {
  id: "demographics",
  title: "Demographic details",
  description: "Who the active users were.",
  dimensions: [d("country", "Country"), d("region", "Region"), d("city", "City"), d("language", "Language")],
  metrics: USER_COLUMNS,
};

const PAGES_TABLE: Ga4TableSpec = {
  id: "pages",
  title: "Pages and screens",
  description: "Views of web pages and app screens.",
  dimensions: [
    d("unifiedScreenName", "Page title and screen name"),
    d("unifiedPagePathScreen", "Page path and screen class"),
    d("pageTitle", "Page title"),
    d("pagePath", "Page path"),
  ],
  metrics: [VIEWS, ACTIVE, m("screenPageViewsPerUser", "Views per user"), AVG_ENGAGEMENT_PER_USER, EVENTS, KEY_EVENTS],
  wrap: true,
};

const EVENTS_TABLE: Ga4TableSpec = {
  id: "events",
  title: "Events",
  description: "Every event the property recorded.",
  dimensions: [d("eventName", "Event name")],
  metrics: [EVENTS, TOTAL_USERS, m("eventCountPerUser", "Events per user")],
};

const VIEWS_BY_PAGE: Ga4CardSpec = {
  ...card("unifiedScreenName", "Views by page title and screen name", "screenPageViews", "Views", "views"),
  wrap: true,
};

export const GA4_VIEW_SPECS: Partial<Record<Ga4View, Ga4ViewSpec>> = {
  "traffic-overview": {
    overview: [ACTIVE, NEW, SESSIONS, ENGAGED, RATE, AVG_ENGAGEMENT_PER_USER],
    cards: [
      card("firstUserDefaultChannelGroup", "New users by first user channel group", "newUsers", "New users", "new users"),
      card("sessionDefaultChannelGroup", "Sessions by session channel group", "sessions", "Sessions", "sessions"),
      card("sessionSourceMedium", "Sessions by session source / medium", "sessions", "Sessions", "sessions"),
      card("country", "Active users by country"),
      VIEWS_BY_PAGE,
    ],
  },
  "engagement-overview": {
    overview: [
      AVG_ENGAGEMENT_PER_USER,
      ENGAGED_SESSIONS_PER_USER,
      AVG_ENGAGEMENT_PER_SESSION,
      VIEWS,
      EVENTS,
      daily("dauPerMau", "DAU / MAU"),
    ],
    cards: [card("eventName", "Event count by event name", "eventCount", "Event count", "events"), VIEWS_BY_PAGE],
  },
  // Without age, gender and interests (owner's choice, 2026-12-02: no Google signals data for these properties).
  "user-attributes-overview": {
    cards: [
      card("country", "Active users by country"),
      card("city", "Active users by city"),
      card("language", "Active users by language"),
    ],
  },
  "tech-overview": {
    cards: [
      card("platform", "Active users by platform"),
      card("operatingSystem", "Active users by operating system"),
      card("platformDeviceCategory", "Active users by platform / device category"),
      card("browser", "Active users by browser"),
      card("deviceCategory", "Active users by device category"),
      card("screenResolution", "Active users by screen resolution"),
      card("appVersion", "Active users by app version"),
      card("mobileDeviceModel", "Active users by device model"),
    ],
  },
  demographics: { tables: [DEMOGRAPHICS_TABLE] },
  pages: { tables: [PAGES_TABLE] },
  events: { tables: [EVENTS_TABLE] },
  audiences: {
    tables: [
      {
        id: "audiences",
        title: "Audiences",
        description: "Audiences defined in Google Analytics and their users in this period.",
        dimensions: [d("audienceName", "Audience")],
        metrics: [ACTIVE, NEW, SESSIONS, m("screenPageViewsPerSession", "Views per session"), AVG_ENGAGEMENT_PER_USER],
        emptyDescription: "No audience had users in this period. Audiences are set up in Google Analytics (Admin → Audiences).",
      },
    ],
  },
  "tech-details": {
    tables: [
      {
        id: "tech",
        title: "Tech details",
        description: "Browsers, devices, operating systems and app versions of the active users.",
        dimensions: [
          d("browser", "Browser"),
          d("deviceCategory", "Device category"),
          d("operatingSystem", "Operating system"),
          d("operatingSystemWithVersion", "OS with version"),
          d("platform", "Platform"),
          d("platformDeviceCategory", "Platform / device category"),
          d("screenResolution", "Screen resolution"),
          d("mobileDeviceBranding", "Device brand"),
          d("mobileDeviceModel", "Mobile model"),
          d("appVersion", "App version"),
        ],
        metrics: USER_COLUMNS,
      },
    ],
  },
};

/** The Data API metrics a list of metric specs needs (ratios need both parts), without repeats. */
export function apiMetrics(metrics: readonly Ga4MetricSpec[]): string[] {
  const names = metrics.flatMap((x) => (x.apiName ? [x.apiName] : x.ratio ? [x.ratio.numerator, x.ratio.denominator] : []));
  return [...new Set(names)];
}
