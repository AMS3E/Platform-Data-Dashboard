import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Shared look of text inputs and native selects (border, focus ring, invalid state). */
export const controlClasses =
  "w-full rounded-md border border-input bg-surface px-3 text-sm text-foreground transition-colors " +
  "placeholder:text-subtle-foreground hover:border-border-strong " +
  "focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger";

/** shadcn/ui Input (new-york) with this dashboard's control style. */
function Input({ className, type, ...props }: ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(controlClasses, "h-9", className)} {...props} />;
}

export { Input };
