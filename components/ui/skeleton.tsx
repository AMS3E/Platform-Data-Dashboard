import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** shadcn/ui Skeleton (new-york): loading placeholder, hidden from assistive technology. */
function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="skeleton" aria-hidden="true" className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />
  );
}

export { Skeleton };
