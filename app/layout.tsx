import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { StoreProvider } from "@/store/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Platform Dashboard", template: "%s · Platform Dashboard" },
  description: "Analytics for your connected Facebook Pages, YouTube channels, TikTok accounts and GA4 properties.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Every request is rendered at request time (see connection() below), so this layout is allowed to block
// instead of serving a prerendered App Shell (Cache Components `instant` route segment config).
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // The per-request CSP nonce from proxy.ts can only be applied to dynamically rendered HTML.
  await connection();
  // Dark by default; the theme toggle stores "light" in a cookie so the first paint already matches.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="en"
      data-theme={theme}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen">
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
