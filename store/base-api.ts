import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { credentialsReceived, sessionExpired, type AuthState } from "@/features/auth/auth-slice";
import type { AuthResponse } from "@/lib/api-types";

/** Same-origin API base. `/api/*` is forwarded to Spring Boot by Next.js rewrites or the reverse proxy. */
export function apiBaseUrl(): string {
  if (typeof window !== "undefined") return `${window.location.origin}/api`;
  return `${(process.env.BACKEND_URL ?? "http://localhost:8080").replace(/\/$/, "")}/api`;
}

/** Endpoints authenticated by credentials or the refresh cookie — never by a Bearer token. */
const PUBLIC_AUTH_PATHS = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

/** Header required by the backend's CSRF guard on the cookie-based auth endpoints. */
export const CSRF_HEADER = { "X-Requested-With": "pdd" } as const;

function urlOf(args: string | FetchArgs): string {
  return typeof args === "string" ? args : args.url;
}

export function isPublicAuthPath(url: string): boolean {
  const path = url.split("?")[0] ?? url;
  return PUBLIC_AUTH_PATHS.includes(path);
}

let cachedBaseUrl: string | null = null;
let cachedBaseQuery: ReturnType<typeof fetchBaseQuery> | null = null;

function rawBaseQuery(): ReturnType<typeof fetchBaseQuery> {
  const baseUrl = apiBaseUrl();
  if (!cachedBaseQuery || cachedBaseUrl !== baseUrl) {
    cachedBaseUrl = baseUrl;
    cachedBaseQuery = fetchBaseQuery({
      baseUrl,
      credentials: "same-origin",
      prepareHeaders: (headers, { getState, arg }) => {
        headers.set("Accept", "application/json");
        const token = (getState() as { auth: AuthState }).auth.accessToken;
        // An expired Bearer token on a public endpoint would make Spring answer 401, so the
        // public auth endpoints are always called without it.
        if (token && !isPublicAuthPath(urlOf(arg as string | FetchArgs)) && !headers.has("Authorization")) {
          headers.set("Authorization", `Bearer ${token}`);
        }
        return headers;
      },
    });
  }
  return cachedBaseQuery;
}

let refreshInFlight: Promise<boolean> | null = null;

/**
 * On 401: perform ONE shared refresh (concurrent requests wait for the same promise), then
 * retry the original request once. If refreshing fails the session is marked expired and the
 * app shell sends the user to the sign-in page.
 */
export const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions,
) => {
  let result = await rawBaseQuery()(args, api, extraOptions);
  if (result.error?.status === 401 && !isPublicAuthPath(urlOf(args))) {
    if (!refreshInFlight) {
      refreshInFlight = (async () => {
        const refresh = await rawBaseQuery()(
          { url: "/auth/refresh", method: "POST", headers: CSRF_HEADER },
          api,
          extraOptions,
        );
        if (refresh.data) {
          api.dispatch(credentialsReceived(refresh.data as AuthResponse));
          return true;
        }
        api.dispatch(sessionExpired());
        return false;
      })().finally(() => {
        refreshInFlight = null;
      });
    }
    const refreshed = await refreshInFlight;
    if (refreshed) {
      result = await rawBaseQuery()(args, api, extraOptions);
    }
  }
  return result;
};

/** The single RTK Query API. Features add endpoints with `baseApi.injectEndpoints`. */
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithReauth,
  // Coming back to the tab shows the latest synced values without a reload.
  refetchOnFocus: true,
  tagTypes: [
    "Me",
    "Integration",
    "Connection",
    "Discovery",
    "Account",
    "Metrics",
    "Analytics",
    "Content",
    "SyncJob",
    "MetricDefinition",
    "User",
    "Role",
    "Audit",
    "Activity",
    "Audience",
  ],
  refetchOnReconnect: true,
  endpoints: () => ({}),
});
