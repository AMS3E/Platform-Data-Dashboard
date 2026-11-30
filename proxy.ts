import { NextResponse, type NextRequest } from "next/server";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Host name without the port, lower-case (IPv6 literals keep their brackets). */
function hostnameOf(host: string): string {
  const value = host.toLowerCase();
  return value.startsWith("[") ? value.slice(0, value.indexOf("]") + 1) : (value.split(":")[0] ?? value);
}

/**
 * The dashboard must be used from ONE origin (PUBLIC_BASE_URL, the same setting the backend uses): the session refresh is only accepted from that origin, and platform sign-ins return to it.
 * Opening it as http://127.0.0.1:3000 instead of http://localhost:3000 would sign the user out on every reload,
 * so other loopback names are redirected to the configured one. Limited to loopback names so that a reverse proxy
 * that rewrites the Host header can never cause a redirect loop.
 */
function canonicalRedirect(request: NextRequest): NextResponse | null {
  const configured = process.env.PUBLIC_BASE_URL;
  if (!configured) return null;
  let canonical: URL;
  try {
    canonical = new URL(configured);
  } catch {
    return null;
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host || host.toLowerCase() === canonical.host.toLowerCase()) return null;
  if (!LOOPBACK_HOSTS.has(hostnameOf(host)) || !LOOPBACK_HOSTS.has(canonical.hostname.toLowerCase())) return null;
  return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, canonical), 308);
}

/**
 * Sets a strict Content-Security-Policy with a fresh nonce for every page request.
 * Next.js reads the nonce from the request's CSP header and applies it to its own scripts.
 * - script-src: nonce + 'strict-dynamic' (no 'unsafe-inline'); 'unsafe-eval' only in development.
 * - style-src keeps 'unsafe-inline' because server-rendered style attributes (charts) need it.
 * - img-src allows https: for account avatars and video thumbnails served by platform CDNs.
 */
export function proxy(request: NextRequest) {
  const redirect = canonicalRedirect(request);
  if (redirect) return redirect;

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
