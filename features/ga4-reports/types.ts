/** Live Google Analytics 4 reports (GET/POST /api/accounts/{id}/ga4/*), as the backend returns them. */

export type Ga4FilterOperator = "EXACT" | "CONTAINS" | "BEGINS_WITH" | "IN_LIST";

export interface Ga4ReportFilter {
  field: string;
  operator: Ga4FilterOperator;
  values: string[];
  exclude?: boolean;
  /** The row matches when any of field and these fields matches (up to three). */
  alsoFields?: string[];
}

export interface Ga4CohortRequest {
  granularity: "DAILY" | "WEEKLY" | "MONTHLY";
  count: number;
}

/** One report: Data API dimension and metric names, an inclusive range in the property's time zone, and options. */
export interface Ga4ReportQuery {
  dimensions?: string[];
  metrics: string[];
  from: string;
  to: string;
  compareFrom?: string;
  compareTo?: string;
  filters?: Ga4ReportFilter[];
  orderBy?: string;
  desc?: boolean;
  limit?: number;
  offset?: number;
  cohort?: Ga4CohortRequest;
}

export interface Ga4ReportRow {
  dimensionValues: string[];
  /** Null when Google returned no value. */
  metricValues: (number | null)[];
}

export interface Ga4ReportPart {
  from: string;
  to: string;
  rows: Ga4ReportRow[];
  totals: (number | null)[];
  rowCount: number;
}

/** TYPE_INTEGER, TYPE_FLOAT, TYPE_SECONDS, TYPE_MILLISECONDS, TYPE_MINUTES, TYPE_HOURS, TYPE_STANDARD, TYPE_CURRENCY… */
export interface Ga4MetricHeader {
  name: string;
  type: string;
}

export interface Ga4ReportResult {
  dimensions: string[];
  metrics: Ga4MetricHeader[];
  current: Ga4ReportPart;
  /** The comparison range: same dimension values as current (time dimensions: own rows by position). */
  previous: Ga4ReportPart | null;
  currencyCode: string | null;
  quality: { thresholded: boolean; sampled: boolean; otherRow: boolean };
  warnings: string[];
}

export interface Ga4Field {
  apiName: string;
  uiName: string;
  description: string | null;
  category: string | null;
  type: string | null;
  custom: boolean;
}

export interface Ga4Catalog {
  propertyId: string;
  displayName: string | null;
  timeZone: string | null;
  currencyCode: string | null;
  dataAvailableThrough: string | null;
  streams: { name: string; type: string; target: string | null }[];
  keyEvents: string[];
  dimensions: Ga4Field[];
  metrics: Ga4Field[];
  /** Data seen in the last 365 days; null when it could not be checked. */
  availability: { users: boolean | null; ecommerce: boolean | null; keyEvents: boolean | null; demographics: boolean | null };
  warnings: string[];
}

export interface Ga4RealtimeBreakdown {
  key: string;
  dimension: string;
  metrics: string[];
  rows: { value: string; values: (number | null)[] }[];
  /** The metric the card ranks by, and its first item's values per minute (0 = this minute). */
  topMetric: string | null;
  topPerMinute: { minutesAgo: number; value: number }[];
}

export interface Ga4Realtime {
  fetchedAt: string;
  totals: Record<string, number | null>;
  /** 0 = this minute … 29. */
  perMinute: { minutesAgo: number; activeUsers: number | null }[];
  breakdowns: Ga4RealtimeBreakdown[];
  thresholded: boolean;
}
