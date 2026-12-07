"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * "Forgot Password?" help. The dashboard has no self-service reset (no email service), so this explains where to
 * get help instead of linking to a page that cannot work. The panel is portalled outside the auth layout, so it
 * carries the auth theme itself.
 */
export function ForgotPassword() {
  return (
    <Popover>
      <PopoverTrigger className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline">
        Forgot Password?
      </PopoverTrigger>
      <PopoverContent data-theme="dark" align="end" className="auth-theme w-72 p-4">
        <p className="font-semibold">Reset your password</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          Password reset by email isn’t available on this dashboard yet. Ask your dashboard administrator to help you
          get back into your account.
        </p>
      </PopoverContent>
    </Popover>
  );
}
