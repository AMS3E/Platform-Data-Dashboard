"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hasPermission } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { DisplayPanel } from "./display-panel";
import { MetricDefinitionsPanel } from "./metric-definitions-panel";
import { ProfilePanel } from "./profile-panel";

const TABS: { id: string; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "display", label: "Time zone" },
  { id: "metrics", label: "Metric definitions" },
];

export function SettingsView() {
  const permissions = useAppSelector((s) => s.auth.user?.permissions);
  const router = useRouter();
  const pathname = usePathname() ?? "/settings";
  const params = useSearchParams();

  const requested = params?.get("tab") ?? "profile";
  const active = TABS.some((t) => t.id === requested) ? requested : "profile";

  return (
    <>
      <PageHeader title="Settings" />
      {hasPermission(permissions, "user:manage") ? (
        <Alert variant="info" className="mb-4">
          <AlertDescription>
            Users, roles, all accounts and the audit log are managed in{" "}
            <Link href="/admin" className="font-medium underline">
              Administration
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}
      <Tabs
        value={active}
        onValueChange={(id) => router.replace(`${pathname}?tab=${id}`, { scroll: false })}
        className="gap-6"
      >
        <TabsList aria-label="Settings sections">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="profile">
          <ProfilePanel />
        </TabsContent>
        <TabsContent value="display">
          <DisplayPanel />
        </TabsContent>
        <TabsContent value="metrics">
          <MetricDefinitionsPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}
