"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Moon, Settings, ShieldCheck, Sun } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogoutMutation } from "@/features/auth/api/auth-api";
import { useTheme } from "@/lib/browser-store";
import { applyTheme, type Theme } from "@/lib/theme";
import { cn, hasPermission } from "@/lib/utils";
import { useAppSelector } from "@/store/hooks";

export function initials(name: string | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p.charAt(0).toUpperCase()).join("") || "?";
}

export function UserAvatar({ name, className }: { name: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-primary ring-1 ring-inset ring-primary/20",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/** Account menu: settings, theme and sign out. `variant="sidebar"` renders the wide trigger used at the bottom of the sidebar. */
export function UserMenu({ variant = "topbar", collapsed = false }: { variant?: "topbar" | "sidebar"; collapsed?: boolean }) {
  const user = useAppSelector((s) => s.auth.user);
  const router = useRouter();
  const [logout] = useLogoutMutation();
  const theme = useTheme();

  async function onLogout() {
    try {
      await logout().unwrap();
    } catch {
      /* the session is cleared locally either way */
    }
    router.replace("/login");
  }

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
  }

  const triggerLabel = `Account menu for ${user?.displayName ?? "you"}`;
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            aria-label={triggerLabel}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-muted",
              collapsed && "justify-center",
            )}
          >
            <UserAvatar name={user?.displayName} />
            {!collapsed ? (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-foreground">{user?.displayName}</span>
                <span className="block truncate text-xs text-subtle-foreground">{user?.email}</span>
              </span>
            ) : null}
          </button>
        ) : (
          <button
            type="button"
            aria-label={triggerLabel}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-opacity hover:opacity-80"
          >
            <UserAvatar name={user?.displayName} />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label="Account"
        align={variant === "sidebar" ? "start" : "end"}
        side={variant === "sidebar" ? "top" : "bottom"}
        className="w-60"
      >
        <DropdownMenuLabel className="mb-1 border-b border-border px-2 pb-2 pt-1.5 font-normal">
          <span className="block truncate text-[13px] font-medium">{user?.displayName}</span>
          <span className="block truncate text-xs text-muted-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings aria-hidden="true" />
            Settings
          </Link>
        </DropdownMenuItem>
        {hasPermission(user?.permissions, "user:manage") ? (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <ShieldCheck aria-hidden="true" />
              Administration
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={toggleTheme}>
          <ThemeIcon aria-hidden="true" />
          {theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void onLogout()}>
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
