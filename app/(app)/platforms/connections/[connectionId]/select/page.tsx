import type { Metadata } from "next";
import { AccountSelectionView } from "@/features/integrations/components/account-selection-view";

export const metadata: Metadata = { title: "Choose accounts" };

export default async function AccountSelectionPage({ params }: { params: Promise<{ connectionId: string }> }) {
  const { connectionId } = await params;
  return <AccountSelectionView connectionId={connectionId} />;
}
