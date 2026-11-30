import type { SerializedError } from "@reduxjs/toolkit";
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { Inbox, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert";
import { Button } from "./button";
import { Skeleton } from "./skeleton";

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
  compact = false,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-center",
        compact ? "px-4 py-6" : "px-6 py-12",
        className,
      )}
    >
      <span
        className="mb-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface-raised text-muted-foreground [&_svg]:h-4 [&_svg]:w-4"
        aria-hidden="true"
      >
        {icon ?? <Inbox />}
      </span>
      <p className="text-sm font-medium">{title}</p>
      {description ? <div className="max-w-md text-[13px] text-muted-foreground">{description}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title = "This could not be loaded",
  className,
}: {
  error: FetchBaseQueryError | SerializedError | undefined;
  onRetry?: () => void;
  title?: string;
  className?: string;
}) {
  return (
    <Alert variant="destructive" className={className}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{errorMessage(error)}</AlertDescription>
      {onRetry ? (
        <AlertAction>
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  );
}

export function CardGridSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-4", className)} role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-36" />
      ))}
    </div>
  );
}

/** Loading placeholder for a block (chart, table) that keeps the final layout's height. */
export function BlockSkeleton({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <div role="status" aria-label={label} className={cn("flex flex-col gap-2", className)}>
      <Skeleton className="h-full min-h-24 w-full" />
    </div>
  );
}

/**
 * A value the platform does not provide (or that may not be shown, e.g. YouTube derived values). Shows "N/A"
 * with the reason available to pointer, keyboard (focusable) and screen-reader users.
 */
export function NotAvailable({ reason, className }: { reason: string; className?: string }) {
  return (
    <span
      tabIndex={0}
      title={reason}
      className={cn(
        "inline-flex cursor-help items-center rounded text-subtle-foreground underline decoration-dotted decoration-border-strong underline-offset-4",
        className,
      )}
    >
      N/A<span className="sr-only">: {reason}</span>
    </span>
  );
}
