import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { AccountAnalyticsView } from "@/features/analytics/components/account-analytics-view";
import { SNAPSHOT_REPORT, ga4Report } from "@/features/ga4-reports/report-registry";

type Params = Promise<{ platform: string; accountId: string; report: string }>;

/** A report of the GA4 report hub other than Reports snapshot (which is the property page itself). */
function hubReport(platform: string, report: string) {
  const entry = platform === "google-analytics" && report !== SNAPSHOT_REPORT ? ga4Report(report) : undefined;
  return entry ?? null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { platform, report } = await params;
  return { title: hubReport(platform, report)?.title ?? "Report" };
}

export default async function Ga4HubReportPage({ params }: { params: Params }) {
  const { platform, accountId, report } = await params;
  const entry = hubReport(platform, report);
  if (!entry) notFound();
  return (
    <Suspense fallback={<PageSpinner />}>
      <AccountAnalyticsView slug={platform} accountId={accountId} report={entry.id} />
    </Suspense>
  );
}
