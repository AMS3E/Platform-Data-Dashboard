import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { AuthBrandPanel } from "@/features/auth/components/auth-brand-panel";

/** Sign-in and sign-up: always the dark navy look (data-theme), whatever theme the signed-in app uses. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-theme="dark"
      className="auth-theme relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-8 text-foreground sm:px-6 lg:py-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55rem_40rem_at_8%_0%,oklch(0.55_0.2_262/0.4),transparent_65%),radial-gradient(50rem_40rem_at_100%_100%,oklch(0.52_0.22_295/0.4),transparent_65%)]"
      />
      <main className="grid w-full max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] shadow-[0_40px_120px_-40px_oklch(0_0_0/0.8)] backdrop-blur-xl lg:grid-cols-2">
        <AuthBrandPanel />
        <section className="relative flex flex-col justify-center px-6 py-10 sm:px-10 lg:p-12 lg:before:absolute lg:before:inset-y-12 lg:before:left-0 lg:before:w-px lg:before:bg-linear-to-b lg:before:from-transparent lg:before:via-white/15 lg:before:to-transparent xl:p-14">
          <div className="mx-auto w-full max-w-md">{children}</div>
        </section>
        <footer className="flex items-start justify-center gap-2.5 border-t border-white/10 px-6 py-4 text-xs leading-relaxed text-subtle-foreground sm:items-center lg:col-span-2">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-400 sm:mt-0" />
          <p>
            This dashboard never asks for your Facebook, YouTube, TikTok or Google password. Platform access is granted
            on each platform’s own sign-in page.
          </p>
        </footer>
      </main>
    </div>
  );
}
