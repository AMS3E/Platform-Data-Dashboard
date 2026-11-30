import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { SyncHistoryView } from "@/features/sync/components/sync-history-view";

export const metadata: Metadata = { title: "Sync history" };

export default function SyncHistoryPage() {
  // The view reads ?account= (useSearchParams), which needs a Suspense boundary.
  return (
    <Suspense fallback={<PageSpinner />}>
      <SyncHistoryView />
    </Suspense>
  );
}
