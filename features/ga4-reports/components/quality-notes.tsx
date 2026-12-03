import { Info } from "lucide-react";
import type { Ga4ReportResult } from "../types";

/**
 * What Google Analytics did to the data shown: privacy thresholds (rows withheld), sampling (estimates) or rare
 * values grouped as "(other)". Nothing when the data is complete.
 */
export function QualityNotes({ reports }: { reports: readonly (Ga4ReportResult | undefined)[] }) {
  const warnings = [...new Set(reports.flatMap((r) => r?.warnings ?? []))];
  if (!warnings.length) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs text-muted-foreground" aria-label="About this data">
      {warnings.map((w) => (
        <li key={w} className="flex items-start gap-1.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {w}
        </li>
      ))}
    </ul>
  );
}
