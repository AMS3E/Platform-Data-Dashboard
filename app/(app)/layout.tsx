import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { AuthGuard } from "@/components/layout/auth-guard";
import { PageSpinner } from "@/components/ui/spinner";
import { FacebookPagesConfirm } from "@/features/integrations/components/facebook-pages-confirm";

export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <AuthGuard>
        <AppShell>{children}</AppShell>
        {/* Before every Facebook sign-in: tick every Page, because Facebook replaces the shared list. */}
        <FacebookPagesConfirm />
      </AuthGuard>
    </Suspense>
  );
}
