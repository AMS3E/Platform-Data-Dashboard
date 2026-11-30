import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { PlatformAnalyticsView } from "@/features/analytics/components/platform-analytics-view";

export const metadata: Metadata = { title: "Platform analytics" };

export default async function PlatformAnalyticsPage({ params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  return (
    <Suspense fallback={<PageSpinner />}>
      <PlatformAnalyticsView slug={platform} />
    </Suspense>
  );
}
