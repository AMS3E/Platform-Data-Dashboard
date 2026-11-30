import {
  BarChart3,
  FileBarChart,
  FileVideo,
  History,
  LayoutDashboard,
  Plug,
  Settings,
  ShieldCheck,
  UsersRound,
  UserSquare2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown only to users holding this permission (the API enforces it as well). */
  permission?: string;
  /** Extra words matched by the global search. */
  keywords?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Analytics",
    items: [
      { href: "/overview", label: "Overview", icon: LayoutDashboard, keywords: "home dashboard summary" },
      { href: "/analytics", label: "Analytics", icon: BarChart3, keywords: "platforms metrics youtube facebook tiktok ga4" },
      { href: "/content", label: "Content Performance", icon: FileVideo, keywords: "videos posts pages top content" },
      { href: "/audience", label: "Audience", icon: UsersRound, keywords: "countries devices age gender demographics" },
      { href: "/reports", label: "Reports", icon: FileBarChart, keywords: "export csv report builder" },
    ],
  },
  {
    label: "Data sources",
    items: [
      { href: "/platforms", label: "Connected Platforms", icon: Plug, keywords: "connect integrations oauth" },
      { href: "/accounts", label: "Accounts", icon: UserSquare2, keywords: "channels pages properties" },
      { href: "/sync-history", label: "Sync History", icon: History, keywords: "jobs synchronisation logs" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/settings", label: "Settings", icon: Settings, keywords: "profile password metrics catalogue theme" },
      { href: "/admin", label: "Administration", icon: ShieldCheck, permission: "user:manage", keywords: "users roles audit" },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export const BRAND = { name: "Platform Data", tagline: "Unified analytics" };

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
