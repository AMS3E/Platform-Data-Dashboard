"use client";

import { SegmentedControl } from "@/components/ui/segmented-control";
import type { DateFilters } from "@/features/analytics/use-date-filters";
import { GRANULARITIES, bucketCount } from "@/lib/date-range";

/** Above this many daily points a chart gets hard to read; the control suggests a coarser grouping. */
const DENSE_DAILY_POINTS = 400;

/**
 * Section "Metrics view": Daily, Weekly (Monday to Sunday), Monthly or Quarterly grouping for every chart and table.
 * It is part of the dashboard-wide filter and independent of the date range: switching it never changes the range.
 */
export function GranularityControl({ filters, size = "sm", showHint = true }: { filters: DateFilters; size?: "xs" | "sm"; showHint?: boolean }) {
  const points = bucketCount(filters.range, filters.granularity);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        label="Metrics granularity"
        size={size}
        value={filters.granularity}
        onChange={filters.setGranularity}
        options={GRANULARITIES.map((g) => ({ value: g.value, label: g.label }))}
      />
      {showHint && filters.granularity === "DAY" && points > DENSE_DAILY_POINTS ? (
        <span className="text-xs text-muted-foreground">
          {points.toLocaleString()} daily points; Weekly or Monthly reads more easily.
        </span>
      ) : null}
    </div>
  );
}
