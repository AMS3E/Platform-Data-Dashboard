import type { NextConfig } from "next";

/**
 * The browser only ever talks to this origin. `/api/*` is forwarded to the Spring Boot API, so the
 * refresh-token cookie (HttpOnly, SameSite=Strict, Path=/api/auth) stays first-party and no CORS is needed.
 * `next.config.ts` is evaluated at build time, so BACKEND_URL must be set when building.
 */
const backendUrl = (process.env.BACKEND_URL ?? "http://localhost:8080").replace(/\/$/, "");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Self-contained server for the Docker image (node server.js).
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // TikTok redirects to the exact registered callback URI, which ends with "/"; forward it unchanged
  // instead of answering with a 308 to the slash-less path.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
  async headers() {
    // The Content-Security-Policy (with a per-request nonce) is set in proxy.ts.
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
