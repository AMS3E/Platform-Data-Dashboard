import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { PlatformsView } from "@/features/integrations/components/platforms-view";

export const metadata: Metadata = { title: "Connected platforms" };

export default function PlatformsPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <PlatformsView />
    </Suspense>
  );
}
