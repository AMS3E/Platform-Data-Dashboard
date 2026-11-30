import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { ContentView } from "@/features/analytics/components/content-view";

export const metadata: Metadata = { title: "Content performance" };

export default function ContentPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <ContentView />
    </Suspense>
  );
}
