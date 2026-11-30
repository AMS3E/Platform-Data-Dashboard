import type { Metadata } from "next";
import { AudienceView } from "@/features/audience/components/audience-view";

export const metadata: Metadata = { title: "Audience" };

export default function AudiencePage() {
  return <AudienceView />;
}
