"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { PageSpinner } from "@/components/ui/spinner";
import { useRefreshSessionMutation } from "@/features/auth/api/auth-api";
import { baseApi } from "@/store/base-api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

/**
 * Protects the signed-in area. On first load the session is restored from the HttpOnly
 * refresh cookie (POST /api/auth/refresh). If that fails, or the session later expires,
 * the user is sent to the sign-in page with a safe `next` path.
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const status = useAppSelector((s) => s.auth.status);
  const expired = useAppSelector((s) => s.auth.expired);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname() ?? "/overview";
  const searchParams = useSearchParams();
  const [refresh] = useRefreshSessionMutation();
  const attempted = useRef(false);

  useEffect(() => {
    if (status === "unknown" && !attempted.current) {
      attempted.current = true;
      void refresh();
    }
  }, [status, refresh]);

  useEffect(() => {
    if (status !== "anonymous") return;
    dispatch(baseApi.util.resetApiState());
    const query = searchParams?.toString();
    const next = encodeURIComponent(query ? `${pathname}?${query}` : pathname);
    router.replace(`/login?next=${next}${expired ? "&expired=1" : ""}`);
  }, [status, expired, pathname, searchParams, router, dispatch]);

  if (status !== "authenticated") return <PageSpinner label="Checking your session" />;
  return <>{children}</>;
}
