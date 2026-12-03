import { EM_DASH, formatCompact, formatMetricValue, formatPercentChange } from "@/lib/format";

/**
 * Rates and ratios Google Analytics reports as fractions (TYPE_FLOAT, 0.42 = 42%): engagementRate, bounceRate,
 * userKeyEventRate, crashFreeUsersRate, dauPerMau…
 */
export function isFraction(metric: string): boolean {
  return /Rate$/.test(metric) || /^(dau|wau)Per(Wau|Mau)$/.test(metric);
}

const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** A GA4 metric value by its Data API type (TYPE_INTEGER, TYPE_SECONDS, TYPE_CURRENCY…) and name. */
export function formatGa4Value(value: number | null | undefined, type: string | null | undefined, metric: string, currency?: string | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EM_DASH;
  if (isFraction(metric)) return formatMetricValue(value, "RATIO");
  switch (type) {
    case "TYPE_INTEGER":
      return formatMetricValue(value, "COUNT");
    case "TYPE_SECONDS":
      return formatMetricValue(value, "SECONDS");
    case "TYPE_MILLISECONDS":
      return formatMetricValue(value / 1000, "SECONDS");
    case "TYPE_MINUTES":
      return formatMetricValue(value * 60, "SECONDS");
    case "TYPE_HOURS":
      return formatMetricValue(value * 3600, "SECONDS");
    case "TYPE_CURRENCY":
      return currency
        ? new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(value)
        : decimal.format(value);
    default:
      return decimal.format(value);
  }
}

/** Short form for tight places (tables of counts, chart axes): 12.3K for counts, the full value otherwise. */
export function formatGa4Compact(value: number | null | undefined, type: string | null | undefined, metric: string, currency?: string | null): string {
  if (value === null || value === undefined) return EM_DASH;
  if (type === "TYPE_INTEGER" && !isFraction(metric)) return formatCompact(value);
  return formatGa4Value(value, type, metric, currency);
}

/** Change from the comparison value in percent; null without a comparison or from zero. */
export function percentChange(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (current === null || current === undefined || previous === null || previous === undefined || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function formatChange(current: number | null | undefined, previous: number | null | undefined): string | null {
  const change = percentChange(current, previous);
  return change === null ? null : formatPercentChange(change);
}

/** Google's lower-case values read as labels ("desktop" → "Desktop"); "(not set)" and names stay as they are. */
export function ga4Label(dimension: string, value: string): string {
  if (value === "") return "(empty)";
  if (dimension === "deviceCategory" || dimension === "platform" || dimension === "newVsReturning") {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  return value;
}
