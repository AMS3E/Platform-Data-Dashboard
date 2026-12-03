import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/ui/states";
import { formatCompact, formatMetricValue } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface BreakdownRow {
  key: string;
  label: string;
  value: number;
}

/**
 * Ranked list with proportional bars (part-to-whole for one metric of one account). Values are as provided;
 * shares are of the rows shown. Percent breakdowns (e.g. viewer share) are shown as given.
 */
export function BreakdownPanel({
  title,
  description,
  metricLabel,
  rows,
  unit = "COUNT",
  loading,
  error,
  onRetry,
  unavailable,
  limit = 8,
  footnote,
  emptyDescription = "Values appear after the next successful sync.",
  wrapLabels = false,
}: {
  title: string;
  description?: ReactNode;
  metricLabel: string;
  rows: BreakdownRow[];
  unit?: "COUNT" | "PERCENT";
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** When set, the platform cannot provide this breakdown; shown instead of data. */
  unavailable?: string | null;
  limit?: number;
  footnote?: ReactNode;
  /** Shown when there are no rows (stored breakdowns: values appear after the next sync). */
  emptyDescription?: ReactNode;
  /** Long names (page titles) take up to two lines instead of one shortened line. */
  wrapLabels?: boolean;
}) {
  const sorted = [...rows].sort((a, b) => b.value - a.value).slice(0, limit);
  const max = Math.max(...sorted.map((r) => r.value), 0);
  const total = sorted.reduce((sum, r) => sum + r.value, 0);

  return (
    <Card className="flex flex-col gap-3 p-4">
      <SectionHeader as="h3" title={title} description={description} />
      {unavailable ? (
        <EmptyState compact title="Not available" description={unavailable} />
      ) : error ? (
        <ErrorState error={error as never} onRetry={onRetry} />
      ) : loading ? (
        <BlockSkeleton className="h-40" />
      ) : sorted.length === 0 ? (
        <EmptyState compact title="No data for this period" description={emptyDescription} />
      ) : (
        <table className="w-full table-fixed text-[13px]">
          <caption className="sr-only">
            {title}: {metricLabel}
          </caption>
          {/* Fixed layout: the item column takes the rest, so long names are shortened instead of widening the card. */}
          <colgroup>
            <col />
            <col className="w-20" />
            {unit === "COUNT" ? <col className="w-14" /> : null}
          </colgroup>
          <thead className="sr-only">
            <tr>
              <th scope="col">Item</th>
              <th scope="col">{metricLabel}</th>
              {unit === "COUNT" ? <th scope="col">Share</th> : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={row.key} className="group">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  <div className="relative">
                    <div
                      className="absolute inset-y-0 left-0 rounded-sm bg-primary-soft"
                      style={{ width: `${max > 0 ? Math.max((row.value / max) * 100, 1.5) : 0}%` }}
                      aria-hidden="true"
                    />
                    <span
                      // Margins, not padding, around two clamped lines: padding would show the start of a third line.
                      className={cn("relative text-foreground", wrapLabels ? "mx-2 my-1 line-clamp-2 break-words" : "block truncate px-2 py-1")}
                      title={row.label}
                    >
                      {row.label}
                    </span>
                  </div>
                </th>
                <td className="w-20 py-1.5 text-right tabular-nums text-foreground" title={unit === "COUNT" ? formatMetricValue(row.value, "COUNT") : undefined}>
                  {unit === "PERCENT" ? `${row.value.toFixed(1)}%` : formatCompact(row.value)}
                </td>
                {unit === "COUNT" ? (
                  <td className="w-14 py-1.5 text-right text-xs tabular-nums text-subtle-foreground">
                    {total > 0 ? `${((row.value / total) * 100).toFixed(1)}%` : ""}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {footnote && !unavailable ? <p className="text-[11px] leading-relaxed text-subtle-foreground">{footnote}</p> : null}
    </Card>
  );
}
