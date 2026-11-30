"use client";

import { ShieldAlert } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hasPermission } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";
import { AllAccountsPanel } from "./all-accounts-panel";
import { AuditPanel } from "./audit-panel";
import { UsersPanel } from "./users-panel";

/** Administration: users and roles, every user's accounts, and the audit log. Administrators only. */
export function AdminView() {
  const permissions = useAppSelector((s) => s.auth.user?.permissions);
  const router = useRouter();
  const pathname = usePathname() ?? "/admin";
  const params = useSearchParams();

  const tabs: { id: string; label: string }[] = [
    ...(hasPermission(permissions, "user:manage") ? [{ id: "users", label: "Users & roles" }] : []),
    ...(hasPermission(permissions, "account:read-all") ? [{ id: "accounts", label: "All accounts" }] : []),
    ...(hasPermission(permissions, "audit:read") ? [{ id: "audit", label: "Audit log" }] : []),
  ];

  if (tabs.length === 0) {
    return (
      <>
        <PageHeader title="Administration" />
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
          title="Administrator access required"
          description="Only administrators can manage users, roles and all accounts. Ask an administrator to give your account the Administrator role."
        />
      </>
    );
  }

  const requested = params?.get("tab");
  const active = tabs.some((t) => t.id === requested) ? requested! : tabs[0]!.id;

  return (
    <>
      <PageHeader
        title="Administration"
        description="Manage who can use the dashboard, their roles, and every connected account."
      />
      <Tabs
        value={active}
        onValueChange={(id) => router.replace(`${pathname}?tab=${id}`, { scroll: false })}
        className="gap-6"
      >
        <TabsList aria-label="Administration sections">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="users">
          <UsersPanel />
        </TabsContent>
        <TabsContent value="accounts">
          <AllAccountsPanel />
        </TabsContent>
        <TabsContent value="audit">
          <AuditPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}
