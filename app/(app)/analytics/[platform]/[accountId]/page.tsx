import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { AccountAnalyticsView } from "@/features/analytics/components/account-analytics-view";

export const metadata: Metadata = { title: "Account analytics" };

export default async function AccountAnalyticsPage({ params }: PageProps<"/analytics/[platform]/[accountId]">) {
  const { platform, accountId } = await params;
  return (
    <Suspense fallback={<PageSpinner />}>
      <AccountAnalyticsView slug={platform} accountId={accountId} />
    </Suspense>
  );
}
