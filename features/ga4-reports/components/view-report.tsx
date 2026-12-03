"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/states";
import type { Account } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { useGetGa4CatalogQuery } from "../api/ga4-reports-api";
import type { Ga4View } from "../report-registry";
import { GA4_VIEW_SPECS } from "../report-specs";
import { Ga4LiveCards } from "./live-cards";
import { Ga4Overview } from "./overview";
import { Ga4ReportTable } from "./report-table";

/**
 * A report of the GA4 report hub for the selected period: a note when the property has no data of that kind, the
 * overview tiles and chart, the cards and the report tables its spec lists.
 */
export function Ga4ViewReport({
  account,
  view,
  range,
  previous,
}: {
  account: Account;
  view: Ga4View;
  range: DateRange;
  previous: DateRange | null;
}) {
  const spec = GA4_VIEW_SPECS[view];
  const catalog = useGetGa4CatalogQuery(account.id);
  if (!spec) return <EmptyState title="Unknown report" />;
  const notice = catalog.data && spec.notice ? spec.notice(catalog.data) : null;
  return (
    <div className="flex flex-col gap-6">
      {notice ? (
        <Alert variant="info">
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.description}</AlertDescription>
        </Alert>
      ) : null}
      {spec.overview ? <Ga4Overview key={view} account={account} metrics={spec.overview} range={range} previous={previous} /> : null}
      {spec.cards ? <Ga4LiveCards account={account} cards={spec.cards} range={range} previous={previous} /> : null}
      {(spec.tables ?? []).map((table) => (
        <Ga4ReportTable key={table.id} account={account} spec={table} range={range} previous={previous} catalog={catalog.data} />
      ))}
    </div>
  );
}
