import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { AnalyticsOverviewView } from "@/features/analytics/components/analytics-overview-view";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <AnalyticsOverviewView />
    </Suspense>
  );
}
