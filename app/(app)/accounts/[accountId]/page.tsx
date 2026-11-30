import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { AccountDetailView } from "@/features/accounts/components/account-detail-view";

export const metadata: Metadata = { title: "Account" };

export default async function AccountDetailPage({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  return (
    <Suspense fallback={<PageSpinner />}>
      <AccountDetailView accountId={accountId} />
    </Suspense>
  );
}
