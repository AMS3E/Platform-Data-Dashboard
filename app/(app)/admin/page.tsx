import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { AdminView } from "@/features/admin/components/admin-view";

export const metadata: Metadata = { title: "Administration" };

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <AdminView />
    </Suspense>
  );
}
