/**
 * TypeScript mirrors of the backend DTO records (Phase 2 §8). JSON field names match the
 * Java record component names. BigDecimal values arrive as JSON numbers (or null).
 */

export type PlatformCode = "FACEBOOK" | "YOUTUBE" | "TIKTOK" | "GOOGLE_ANALYTICS";
export type PlatformSlug = "facebook" | "youtube" | "tiktok" | "google-analytics";
export type AccessMode = "PUBLIC" | "AUTHORIZED";
export type AccountType = "FACEBOOK_PAGE" | "YOUTUBE_CHANNEL" | "TIKTOK_ACCOUNT" | "GA4_PROPERTY";
export type ConnectionStatus =
  | "ACTIVE"
  | "EXPIRED"
  | "REVOKED"
  | "INSUFFICIENT_SCOPE"
  | "ERROR"
  | "DISCONNECTED";
export type AccountStatus =
  | "ACTIVE"
  | "PAUSED"
  | "NEEDS_REAUTH"
  | "PERMISSION_MISSING"
  | "SYNC_FAILING"
  | "REMOVED";
export type IntegrationHealth = "NOT_CONNECTED" | "HEALTHY" | "ATTENTION_REQUIRED";
export type QualityFlag =
  | "PROVISIONAL"
  | "THRESHOLDED"
  | "SAMPLED"
  | "ROUNDED"
  | "OTHER_ROW"
  | "PARTIAL_DATA"
  | "PARTIAL_PERIOD"
  | "NO_SNAPSHOT"
  | "NOT_AVAILABLE_FOR_RANGE"
  | "PREVIOUS_PERIOD_BEFORE_HISTORY"
  | "DERIVED_VALUE_SUPPRESSED";
export type Granularity = "DAY" | "WEEK" | "MONTH" | "QUARTER";
export type CompareMode =
  | "NONE"
  | "PREVIOUS_PERIOD"
  | "MONTH_OVER_MONTH"
  | "QUARTER_OVER_QUARTER"
  | "YEAR_OVER_YEAR";
export type MetricUnit = "COUNT" | "SECONDS" | "MINUTES" | "RATIO" | "CURRENCY";
export type Aggregation = "SUM" | "LAST" | "NON_ADDITIVE" | "RATIO";
export type MetricCategory =
  | "AUDIENCE"
  | "VIEWS"
  | "UNIQUE_REACH"
  | "ENGAGEMENT"
  | "WATCH_TIME"
  | "TRAFFIC"
  | "KEY_EVENTS"
  | "CONTENT_INVENTORY";
export type MetricScope = "ACCOUNT" | "CONTENT";
export type MetricKind = "GAUGE" | "FLOW";
export type PeriodType = "INSTANT" | "DAY" | "WEEK" | "DAYS_28" | "MONTH" | "QUARTER" | "YEAR";
export type ContentType = "VIDEO" | "SHORT" | "POST" | "REEL" | "LIVE" | "WEB_PAGE";
export type SelectionOutcome =
  | "ADDED"
  | "REACTIVATED"
  | "RELINKED"
  | "ALREADY_ADDED"
  | "NOT_FOUND"
  | "INELIGIBLE";
export type SyncJobType =
  | "ACCOUNT_METRICS"
  | "CHANNEL_STATISTICS"
  | "CONTENT_METRICS"
  | "BACKFILL"
  | "HISTORY_REFRESH"
  | "TOKEN_VALIDATION"
  | "RETENTION_PURGE";
export type SyncTrigger = "INITIAL" | "SCHEDULED" | "MANUAL" | "RETRY";
export type SyncStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "PARTIAL" | "FAILED" | "CANCELLED";
export type LogLevel = "INFO" | "WARN" | "ERROR";
export type UserStatus = "ACTIVE" | "DISABLED";
export type ActorType = "USER" | "SYSTEM" | "PLATFORM_CALLBACK";
export type AuditOutcome = "SUCCESS" | "FAILURE" | "DENIED";
export type AccountScope = "OWN" | "ALL";

export interface PageMeta {
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PageResponse<T> {
  items: T[];
  page: PageMeta;
}

export interface ItemsResponse<T> {
  items: T[];
}

/** RFC 9457 problem document returned for every error. */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  requestId?: string;
  errors?: { field: string; message: string }[];
}

// ---- authentication / authorization -------------------------------------------------------

export interface CurrentUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  permissions: string[];
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  accessTokenExpiresAt: string;
  user: CurrentUser;
}

export interface RegisterRequest {
  email: string;
  displayName: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  /** False: the session ends when the browser closes. Omitted: the session is remembered (older clients). */
  rememberMe?: boolean;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
  status: UserStatus;
  roles: string[];
  locked: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Role {
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}

// ---- integrations / connections / accounts --------------------------------------------------

export interface Integration {
  platform: PlatformCode;
  slug: PlatformSlug;
  displayName: string;
  enabled: boolean;
  configured: boolean;
  supportsPublicAccess: boolean;
  /** Public accounts can be tracked without the owner signing in (YouTube API key). */
  publicAccessConfigured: boolean;
  connectionCount: number;
  accountCount: number;
  health: IntegrationHealth;
  lastSuccessfulSyncAt: string | null;
  /** Why signing in cannot start although the credentials are set (TikTok without an https redirect URI). */
  setupIssue: string | null;
}

export interface ConnectResponse {
  authorizationUrl: string;
  expiresAt: string;
}

/** A connection made from a token created on the platform's site (Facebook: a Business system user token). */
export interface ProvidedTokenResponse {
  connectionId: string;
  externalUserName: string | null;
  reconnected: boolean;
  status: ConnectionStatus;
}

export interface Connection {
  id: string;
  platform: PlatformCode;
  externalUserName: string | null;
  status: ConnectionStatus;
  statusReason: string | null;
  grantedScopes: string[];
  missingScopes: string[];
  connectedAt: string;
  lastValidatedAt: string | null;
  accountCount: number;
  /** Latest successful sync of any account added through this connection. */
  lastSuccessfulSyncAt: string | null;
  /**
   * When the platform ends this sign-in unless the owner consents again (Google in Testing mode: 7 days after
   * consent); null when the platform reports no end date.
   */
  authorizationExpiresAt: string | null;
}

/** A count the platform reported when the account was discovered (for example a channel's subscribers). */
export interface DiscoveredStatistic {
  code: string;
  label: string;
  value: number;
}

export interface DiscoveredAccount {
  externalAccountId: string;
  accountType: AccountType;
  displayName: string;
  handle: string | null;
  avatarUrl: string | null;
  eligible: boolean;
  ineligibleReason: string | null;
  alreadyAdded: boolean;
  accountId: string | null;
  availablePermissions: string[];
  statistics: DiscoveredStatistic[];
}

/** Manual sync of several accounts: accounts that cannot be queued are counted, not failed. */
export interface BulkSyncResult {
  requested: number;
  queued: number;
  alreadyRunning: number;
  needsReauthorization: number;
  jobs: SyncJob[];
}

/** Statuses an account can show (removed accounts are never listed or counted). */
export type VisibleAccountStatus = Exclude<AccountStatus, "REMOVED">;

/** Counts per status; every visible status is present, zero included. */
export type AccountStatusCounts = Record<VisibleAccountStatus, number>;

export interface AccountPlatformCount {
  platform: PlatformCode;
  total: number;
  byStatus: AccountStatusCounts;
}

/** GET /api/accounts/summary: the caller's accounts counted by status, overall and per platform (all four listed). */
export interface AccountSummary {
  total: number;
  byStatus: AccountStatusCounts;
  platforms: AccountPlatformCount[];
}

export interface AccountSelectionRequest {
  externalAccountIds: string[];
}

export interface AccountSelectionResult {
  externalAccountId: string;
  outcome: SelectionOutcome;
  accountId: string | null;
  syncJobId: string | null;
  message: string | null;
}

export interface AccountSelectionResponse {
  results: AccountSelectionResult[];
}

export interface PublicAccountRequest {
  platform: PlatformCode;
  handleOrId: string;
}

export interface Account {
  id: string;
  platform: PlatformCode;
  accountType: AccountType;
  accessMode: AccessMode;
  externalAccountId: string;
  displayName: string;
  handle: string | null;
  avatarUrl: string | null;
  status: AccountStatus;
  statusReason: string | null;
  availablePermissions: string[];
  connectionId: string | null;
  reportingTimezone: string;
  lastSuccessfulSyncAt: string | null;
  historyAvailableFrom: string | null;
  /** Latest day with daily values (platforms publish recent days late); null without daily data. */
  dataAvailableThrough: string | null;
  createdAt: string;
  /** Only in the administrators' all-accounts view (scope=ALL); null otherwise. */
  owner: AccountOwner | null;
  /** The account's description as the platform returns it (YouTube: the channel description). */
  description: string | null;
  /** ISO 3166-1 alpha-2 country the owner set on the platform. */
  countryCode: string | null;
  /** The day the account was created on the platform. */
  platformCreatedOn: string | null;
}

export interface AccountOwner {
  id: string;
  email: string;
  displayName: string;
}

/**
 * What can be said about one metric of one account, whatever period is selected: values stored, nothing stored yet
 * but expected (first sync, a platform's first report), synced without any value, not covered by the authorization,
 * not provided by the platform, or the last read failed.
 */
export type MetricDataState = "AVAILABLE" | "PENDING" | "NO_DATA" | "PERMISSION_REQUIRED" | "UNSUPPORTED" | "FAILED";

export interface MetricCapability {
  metricCode: string;
  /** Whether the account can provide it (now or once a first report arrives). */
  available: boolean;
  /** Why it is not available, pending, without data or failed. */
  reason: string | null;
  state: MetricDataState;
  /** First stored day (daily values, else recorded counts); null without stored values and for content metrics. */
  firstDate: string | null;
  /** Latest stored day: for daily metrics the newest day the platform has published. */
  latestDate: string | null;
  /** When the platform's first report is expected (metrics delivered as delayed report files). */
  expectedBy: string | null;
  /** The same as a moment, when the platform documents it (YouTube: 48 hours after the report job). */
  expectedAt?: string | null;
  /** Daily values stored, but none other than zero in the last 90 days: left out of the dashboard's lists. */
  inactive?: boolean;
}

export interface DataPolicy {
  publicDataRetentionDays: number | null;
  derivedMetricsAllowed: boolean;
  maxHistoryDays: number | null;
}

export type SyncState =
  | "CONNECTED"
  | "IMPORTING"
  | "SYNCING"
  | "UP_TO_DATE"
  | "DATA_DELAYED"
  | "SYNC_FAILED"
  | "AUTHORIZATION_EXPIRED";

/** Current statistics (subscribers, lifetime views, videos, name, avatar). */
export interface StatisticsSyncStatus {
  /** When they were last retrieved successfully. */
  lastRetrievedAt: string | null;
  lastAttemptAt: string | null;
  /** Why the last attempt failed (null after a success). */
  error: string | null;
  /** Refreshed on their own schedule (YouTube) rather than with every sync. */
  separate: boolean;
  nextSyncAt: string | null;
}

/**
 * Daily analytics. The time of a check is not the date of the data: `latestStoredDate` is the newest reporting day,
 * and the days from `pendingFrom` to `pendingTo` (platform days, `reportingTimezone`) are not published yet.
 */
export interface AnalyticsSyncStatus {
  /** When the platform was last asked successfully. */
  lastCheckedAt: string | null;
  /** Newest day the platform returned in that check. */
  latestAvailableDate: string | null;
  /** Newest day with stored daily values. */
  latestStoredDate: string | null;
  pendingFrom: string | null;
  pendingTo: string | null;
  /** Each pending day on the platform's clock, oldest first (at most the newest 31). */
  pendingDays: PendingDay[];
  expectedDate: string | null;
  reportingTimezone: string;
  error: string | null;
  nextSyncAt: string | null;
}

/**
 * A day asked for but not returned yet: over on the platform's clock and not released, still running there, or not
 * begun there yet (YouTube's Nov 18 begins at 15:00 in Phnom Penh). `startsAt`/`endsAt` are its platform-day bounds.
 */
export interface PendingDay {
  date: string;
  state: "NOT_RELEASED" | "IN_PROGRESS" | "NOT_STARTED";
  startsAt: string;
  endsAt: string;
}

/** How far one data category has been published, judged against how late the platform has been publishing. */
export type DataAvailabilityState = "NOT_CHECKED" | "CURRENT" | "WAITING" | "DELAYED" | "FAILED" | "NO_DATA";

/**
 * One data category of an account (YouTube: daily channel analytics, traffic sources, cards, per-video analytics,
 * impressions), with its own newest day. Days are platform days (the account's reporting time zone).
 */
export interface DataCategoryAvailability {
  key: string;
  label: string;
  state: DataAvailabilityState;
  earliestAvailableDate: string | null;
  /** Newest stored day: how far the platform has published this category. */
  latestAvailableDate: string | null;
  pendingFrom: string | null;
  pendingTo: string | null;
  /** Newest day the platform usually has by now, from its observed delay; null while it is being learned. */
  expectedDate: string | null;
  lastRequestedFrom: string | null;
  lastRequestedTo: string | null;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  error: string | null;
  /** Median hours between the end of a day and its arrival; null until enough days were observed. */
  typicalLagHours: number | null;
  lagSamples: number;
  minimumLagSamples: number;
}

/** How current one account's data is (computed by the backend). */
export interface AccountSyncStatus {
  state: SyncState;
  reason: string;
  /** Last successful sync of any kind (a statistics refresh included). */
  lastSuccessfulSyncAt: string | null;
  lastAttemptAt: string | null;
  /** Newest day with daily values (null without daily data). */
  latestReportingDate: string | null;
  /** Newest day the platform normally has published by now. */
  expectedReportingDate: string | null;
  nextScheduledSyncAt: string | null;
  activeJob: {
    id: string;
    jobType: SyncJobType;
    status: SyncStatus;
    startedAt: string | null;
    recordsWritten: number;
    apiCalls: number;
    /** When a queued job runs (again). */
    nextAttemptAt: string | null;
    /** Why a queued job waits past now: the platform's rate limit or daily quota. */
    waitingFor: "RATE_LIMITED" | "QUOTA_EXHAUSTED" | null;
  } | null;
  lastWarning: string | null;
  statistics: StatisticsSyncStatus;
  /** Null for accounts without daily data (public tracking). */
  analytics: AnalyticsSyncStatus | null;
  /**
   * Current statistics of the account's content (YouTube: every video's views, likes, comments and details), read on
   * their own schedule; null for platforms that read them with their analytics.
   */
  contentStatistics: StatisticsSyncStatus | null;
  /** Each data category with its own newest day; empty for accounts without daily data. */
  categories: DataCategoryAvailability[];
}

export interface AccountDetail {
  account: Account;
  connection: Connection | null;
  capabilities: MetricCapability[];
  dataPolicy: DataPolicy;
  syncStatus: AccountSyncStatus;
}

// ---- analytics -------------------------------------------------------------------------------

export interface SeriesPoint {
  periodStart: string;
  periodEnd: string;
  value: number | null;
  flags: QualityFlag[];
}

export interface MetricSeries {
  accountId: string | null;
  metricCode: string;
  unit: MetricUnit;
  aggregation: Aggregation;
  granularity: Granularity;
  dimensionKey: string | null;
  dimensionValue: string | null;
  points: SeriesPoint[];
}

export interface PeriodValue {
  from: string;
  to: string;
  value: number | null;
  coverage: number;
  flags: QualityFlag[];
}

export interface Comparison {
  accountId: string | null;
  accountName: string | null;
  metricCode: string;
  metricName: string;
  platform: PlatformCode;
  unit: MetricUnit;
  mode: CompareMode;
  current: PeriodValue;
  previous: PeriodValue | null;
  absoluteChange: number | null;
  percentChange: number | null;
  changeSuppressedReason: string | null;
}

export interface ChartAnnotation {
  date: string;
  platform: PlatformCode;
  label: string;
}

export interface TrendResponse {
  from: string;
  to: string;
  granularity: Granularity;
  series: MetricSeries[];
  annotations: ChartAnnotation[];
}

export interface ContentMetricValue {
  value: number | null;
  asOf: string;
  flags: QualityFlag[];
}

export type ContentSort = "NEWEST" | "VIEWS";

export interface ContentItem {
  id: string;
  accountId: string;
  platform: PlatformCode;
  externalContentId: string;
  contentType: ContentType;
  title: string | null;
  /** The platform's text for the item (a TikTok caption); null when none. Can equal the title. */
  description: string | null;
  permalink: string | null;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  metrics: Record<string, ContentMetricValue>;
  /** The view metric used for "sort by views" and for {@link trend}; null when the platform has none. */
  primaryMetricCode: string | null;
  /** Recorded snapshots of the primary metric over the last 30 days of the range (as provided, not derived). */
  trend: SeriesPoint[];
}

export type AudienceUnit = "COUNT" | "PERCENT";

export interface AudienceRow {
  key: string;
  label: string;
  value: number;
}

export interface AudienceBreakdown {
  key: string;
  title: string;
  metricLabel: string;
  unit: AudienceUnit;
  rows: AudienceRow[];
}

export interface AudienceResponse {
  accountId: string;
  platform: PlatformCode;
  from: string;
  to: string;
  available: boolean;
  unavailableReason: string | null;
  breakdowns: AudienceBreakdown[];
}

export interface PlatformOverview {
  platform: PlatformCode;
  accountCount: number;
  kpis: Comparison[];
}

export interface Overview {
  from: string;
  to: string;
  compare: CompareMode;
  platforms: PlatformOverview[];
}

export interface MetricDefinition {
  code: string;
  platform: PlatformCode;
  displayName: string;
  description: string;
  category: MetricCategory;
  scope: MetricScope;
  kind: MetricKind;
  aggregation: Aggregation;
  unit: MetricUnit;
  supportedPeriods: PeriodType[];
  accessRequirement: AccessMode;
  derived: boolean;
  dimensionKey: string | null;
  deprecatedOn: string | null;
  notes: string | null;
}

// ---- synchronization / audit -----------------------------------------------------------------

export interface SyncJob {
  id: string;
  accountId: string | null;
  connectionId: string | null;
  platform: PlatformCode | null;
  jobType: SyncJobType;
  trigger: SyncTrigger;
  status: SyncStatus;
  /** Days asked for. */
  rangeStart: string | null;
  rangeEnd: string | null;
  /** First and last day the platform returned daily values for (null: none returned, or no daily analytics read). */
  reportedFrom: string | null;
  reportedTo: string | null;
  attempt: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  recordsWritten: number;
  apiCalls: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface SyncLog {
  occurredAt: string;
  level: LogLevel;
  event: string;
  endpoint: string | null;
  httpStatus: number | null;
  platformErrorCode: string | null;
  durationMs: number | null;
  message: string | null;
}

export interface SyncJobDetail {
  job: SyncJob;
  logs: SyncLog[];
}

export interface AuditLog {
  id: number;
  occurredAt: string;
  actorType: ActorType;
  actorUserId: string | null;
  actorDisplayName: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: AuditOutcome;
  details: Record<string, unknown>;
}

export type ActivitySeverity = "SUCCESS" | "INFO" | "WARNING" | "ERROR";

export interface ActivityItem {
  id: string;
  occurredAt: string;
  type: string;
  severity: ActivitySeverity;
  title: string;
  detail: string | null;
  platform: PlatformCode | null;
  accountId: string | null;
  connectionId: string | null;
}
