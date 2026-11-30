import type { ReactNode } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { BRAND } from "@/components/layout/nav-items";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,var(--primary-soft),transparent_70%)]"
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <BrandMark className="h-16 w-16 shadow-sm" />
          <div>
            <p className="text-base font-semibold">{BRAND.name}</p>
            <p className="text-[13px] text-muted-foreground">YouTube, Facebook Pages, TikTok and Google Analytics in one place</p>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-6 shadow-popover">{children}</div>
        <p className="mt-4 text-center text-xs leading-relaxed text-subtle-foreground">
          This dashboard never asks for your Facebook, YouTube, TikTok or Google password. Platform access is granted on
          each platform’s own sign-in page.
        </p>
      </div>
    </main>
  );
}
