import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/login", label: "Sign In" },
  { href: "/register", label: "Sign Up" },
] as const;

type AuthPath = (typeof TABS)[number]["href"];

/** Page heading of the sign-in and sign-up pages, with the switcher between them (links: each tab is a page). */
export function AuthHeader({
  title,
  emoji,
  description,
  active,
}: {
  title: string;
  emoji?: string;
  description: string;
  active: AuthPath;
}) {
  return (
    <header className="mb-7">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
        {title}
        {emoji ? <span aria-hidden="true"> {emoji}</span> : null}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
      <nav aria-label="Sign in or sign up" className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-border bg-background/60 p-1">
        {TABS.map((tab) => {
          const current = tab.href === active;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "rounded-lg py-2 text-center text-sm font-medium transition-colors",
                current
                  ? "bg-linear-to-r from-blue-600/30 to-violet-600/30 text-foreground shadow-sm ring-1 ring-white/15"
                  : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
