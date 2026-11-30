"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field, Select } from "@/components/ui/form-controls";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlatformLabel } from "@/components/platform/platform-logo";
import type { PlatformCode } from "@/lib/api-types";
import { humanize } from "@/lib/format";
import { PLATFORMS } from "@/lib/platforms";
import { useGetMetricDefinitionsQuery } from "@/features/analytics/api/analytics-api";

const AGGREGATION_HELP = {
  SUM: "Daily values are added up for a range.",
  LAST: "The latest snapshot in the range is used.",
  NON_ADDITIVE: "Unique counts or averages: taken from the platform for the exact range, never summed.",
  RATIO: "Recalculated from its parts for the range.",
} as const;

export function MetricDefinitionsPanel() {
  const [platform, setPlatform] = useState<PlatformCode | "">("");
  const definitions = useGetMetricDefinitionsQuery(platform || undefined);

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Every metric keeps its platform’s own definition. The aggregation rule explains how a value for a date range is
        produced; metrics from different platforms are never combined.
      </p>
      <Field label="Platform" className="w-56">
        {(p) => (
          <Select {...p} value={platform} onChange={(e) => setPlatform(e.target.value as PlatformCode | "")}>
            <option value="">All platforms</option>
            {PLATFORMS.map((pl) => (
              <option key={pl.code} value={pl.code}>
                {pl.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {definitions.isLoading ? (
        <Skeleton className="h-64" />
      ) : definitions.isError ? (
        <ErrorState error={definitions.error} onRetry={definitions.refetch} />
      ) : (definitions.data?.items.length ?? 0) === 0 ? (
        <EmptyState title="No metric definitions" />
      ) : (
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead>Platform</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Aggregation</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead>Access</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {definitions.data!.items.map((d) => (
                <TableRow key={`${d.platform}-${d.code}`}>
                  <TableCell className="max-w-[24rem]">
                    <p className="font-medium">{d.displayName}</p>
                    <p className="text-xs text-muted-foreground">{d.description}</p>
                    {d.notes ? <p className="mt-1 text-xs text-warning">{d.notes}</p> : null}
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">{d.code}</p>
                  </TableCell>
                  <TableCell>
                    <PlatformLabel platform={d.platform} />
                  </TableCell>
                  <TableCell>{d.kind === "GAUGE" ? "Snapshot" : "Per period"}</TableCell>
                  <TableCell title={AGGREGATION_HELP[d.aggregation]}>{humanize(d.aggregation)}</TableCell>
                  <TableCell>{humanize(d.unit)}</TableCell>
                  <TableCell>
                    <Badge variant={d.accessRequirement === "PUBLIC" ? "info" : "secondary"}>
                      {d.accessRequirement === "PUBLIC" ? "Public" : "Owner authorization"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
