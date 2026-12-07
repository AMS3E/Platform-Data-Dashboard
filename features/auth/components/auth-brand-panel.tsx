import { Activity, ShieldCheck, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { PlatformLogo } from "@/components/platform/platform-logo";
import { PLATFORMS } from "@/lib/platforms";
import { DashboardIllustration } from "./dashboard-illustration";

const FEATURES = [
  { icon: Activity, title: "Real-Time Analytics", text: "Up-to-date numbers from every account." },
  { icon: ShieldCheck, title: "Secure & Reliable", text: "Access granted on each platform’s own sign-in." },
  { icon: Sparkles, title: "Powerful Insights", text: "Compare platforms, periods and content." },
];

/**
 * Left side of the sign-in pages. Below the large breakpoint only the brand and platform icons are shown, above
 * the form; the illustration and features need the two-column width.
 */
export function AuthBrandPanel() {
  return (
    <section
      aria-label="About Platform Data Dashboard"
      className="flex flex-col items-center gap-6 px-6 pt-10 text-center sm:px-10 lg:items-start lg:gap-9 lg:p-12 lg:text-left xl:p-14"
    >
      <div className="flex flex-col items-center gap-4 lg:items-start">
        <BrandMark className="size-14 rounded-2xl shadow-lg shadow-blue-950/60 lg:size-16" />
        <div>
          <p className="text-2xl font-semibold tracking-tight sm:text-3xl xl:text-4xl">
            Platform Data{" "}
            <span className="bg-linear-to-r from-sky-300 via-blue-400 to-violet-400 bg-clip-text text-transparent">
              Dashboard
            </span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            One Dashboard – Multiple Platforms – Multiple Accounts
          </p>
        </div>
      </div>

      <ul aria-label="Supported platforms" className="flex flex-wrap justify-center gap-3">
        {PLATFORMS.map((platform) => (
          <li
            key={platform.code}
            title={platform.name}
            className="grid size-11 place-items-center rounded-xl border border-white/10 bg-white/[0.06] shadow-sm"
          >
            <PlatformLogo platform={platform.code} className="size-5" />
          </li>
        ))}
      </ul>

      <DashboardIllustration className="hidden w-full lg:block" />

      <ul className="hidden gap-5 lg:grid lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <span className="grid size-10 place-items-center rounded-xl bg-linear-to-br from-blue-600/25 to-violet-600/25 text-blue-300 ring-1 ring-white/10">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
