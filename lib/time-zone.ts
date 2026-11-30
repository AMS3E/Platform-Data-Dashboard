/**
 * The dashboard's display time zone: "today", the date presets, every time of day shown (syncs, live counters,
 * audit entries) follow it. Platform daily values keep the platform's own day boundaries (YouTube and Facebook:
 * US Pacific Time, TikTok: UTC, Google Analytics: the property's zone), which no API lets a client change.
 */

/** The team works in Cambodia. */
export const DEFAULT_TIME_ZONE = "Asia/Phnom_Penh";

/** Zones offered first in the settings (the rest follow alphabetically). */
export const COMMON_TIME_ZONES = [
  "Asia/Phnom_Penh",
  "Asia/Bangkok",
  "Asia/Ho_Chi_Minh",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

let displayTimeZone = DEFAULT_TIME_ZONE;

/** Set once the saved preference is known (StoreProvider); formatters read it on every call. */
export function setDisplayTimeZone(zone: string): void {
  displayTimeZone = isValidTimeZone(zone) ? zone : DEFAULT_TIME_ZONE;
}

export function getDisplayTimeZone(): string {
  return displayTimeZone;
}

export function isValidTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Every zone the browser knows (falls back to the common list in older browsers). */
export function allTimeZones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  const zones = supported ? supported("timeZone") : [];
  return [...new Set([...COMMON_TIME_ZONES, ...zones])];
}

const partsCache = new Map<string, Intl.DateTimeFormat>();

/**
 * A zone Intl accepts. Java writes UTC as "Z" (older TikTok accounts were stored with it), which Intl rejects; any zone
 * the browser does not know falls back to UTC instead of breaking the page.
 */
function intlZone(zone: string): string {
  if (zone === "Z") return "UTC";
  return isValidTimeZone(zone) ? zone : "UTC";
}

function partsFormat(zone: string): Intl.DateTimeFormat {
  let format = partsCache.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: intlZone(zone),
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(zone, format);
  }
  return format;
}

/** Wall-clock fields of an instant in a zone. */
function wallClock(instant: number, zone: string): { y: number; m: number; d: number; h: number; min: number; s: number } {
  const parts = Object.fromEntries(partsFormat(zone).formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  return { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day), h: Number(parts.hour) % 24, min: Number(parts.minute), s: Number(parts.second) };
}

/** Offset of a zone from UTC at an instant, in milliseconds (Phnom Penh: +7 h). */
export function zoneOffsetMs(instant: number, zone: string): number {
  const w = wallClock(instant, zone);
  return Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - Math.floor(instant / 1000) * 1000;
}

/** The calendar date (YYYY-MM-DD) of an instant in a zone. */
export function dateInZone(instant: number, zone: string): string {
  const w = wallClock(instant, zone);
  return `${String(w.y).padStart(4, "0")}-${String(w.m).padStart(2, "0")}-${String(w.d).padStart(2, "0")}`;
}

/** The first instant (00:00) of a calendar date in a zone, in epoch milliseconds. */
export function startOfDayInZone(day: string, zone: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  // Two passes settle the offset also on daylight-saving days.
  let instant = guess - zoneOffsetMs(guess, zone);
  instant = guess - zoneOffsetMs(instant, zone);
  return instant;
}

/** "UTC+7", "UTC−8", "UTC+5:30". */
export function utcOffsetLabel(zone: string, instant: number = Date.now()): string {
  const minutes = Math.round(zoneOffsetMs(instant, zone) / 60_000);
  if (minutes === 0) return "UTC";
  const sign = minutes > 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  return `UTC${sign}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, "0")}` : ""}`;
}

/** "Phnom Penh (UTC+7)". */
export function timeZoneLabel(zone: string, instant: number = Date.now()): string {
  const city = zone === "UTC" ? "UTC" : (zone.split("/").at(-1) ?? zone).replace(/_/g, " ");
  return zone === "UTC" ? "UTC" : `${city} (${utcOffsetLabel(zone, instant)})`;
}

const formatCache = new Map<string, Intl.DateTimeFormat>();

/** An Intl formatter in the display zone (cached per zone and options). */
export function zonedFormat(options: Intl.DateTimeFormatOptions, zone: string = displayTimeZone): Intl.DateTimeFormat {
  const key = `${zone}|${JSON.stringify(options)}`;
  let format = formatCache.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, { ...options, timeZone: intlZone(zone) });
    formatCache.set(key, format);
  }
  return format;
}

/**
 * The instants a platform day (00:00–24:00 in the platform's zone) starts and ends, to show them in the display zone:
 * a YouTube day Nov 13 runs from Nov 13, 3:00 PM to Nov 14, 3:00 PM in Phnom Penh.
 */
export function platformDayWindow(day: string, platformZone: string): { start: number; end: number } {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { start: startOfDayInZone(day, platformZone), end: startOfDayInZone(next, platformZone) };
}

/** The current moment in the dashboard's time zone, for an exported file ("Nov 17, 2026, 3:30 PM Phnom Penh time"). */
export function nowInDisplayZone(): string {
  const zone = getDisplayTimeZone();
  const when = zonedFormat({ month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }, zone);
  return `${when.format(Date.now())} ${timeZoneLabel(zone).split(" (")[0]} time`;
}
