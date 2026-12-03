"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Account } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatCalendarDate } from "@/lib/format";
import { useGetGa4CatalogQuery } from "../api/ga4-reports-api";

/**
 * Why a property's reports are empty, when Google Analytics itself has nothing: no users at all in the last 365 days
 * (an app property that never sent events: ams-mobile-*), or no data after the property's last day (AMS Sports
 * stopped on Jun 19) for a period that starts later. Nothing otherwise.
 */
export function Ga4DataNotice({ account, range }: { account: Account; range: DateRange | null }) {
  const catalog = useGetGa4CatalogQuery(account.id);
  if (catalog.data?.availability.users === false) {
    return (
      <Alert variant="info">
        <AlertTitle>No data from this property</AlertTitle>
        <AlertDescription>
          Google Analytics recorded no users for this property in the last 365 days, so its reports are empty. If it is an
          app or a website you expect data from, check that its data stream sends events to this property.
        </AlertDescription>
      </Alert>
    );
  }
  const lastDay = account.dataAvailableThrough;
  if (range && lastDay !== null && lastDay < range.from) {
    return (
      <Alert variant="info">
        <AlertTitle>No data after {formatCalendarDate(lastDay)}</AlertTitle>
        <AlertDescription>
          Google Analytics has no data for this property after {formatCalendarDate(lastDay)}, so this period is empty.
          Choose a period that ends on or before {formatCalendarDate(lastDay)} to see its reports.
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}
