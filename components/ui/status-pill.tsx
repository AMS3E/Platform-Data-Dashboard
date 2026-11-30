import { cn } from "@/lib/utils";

/**
 * One status vocabulary for the whole dashboard. Colour is never the only signal: every pill has a text label,
 * and syncing pulses.
 */
export type StatusKind =
  | "connected"
  | "syncing"
  | "queued"
  | "attention"
  | "expired"
  | "error"
  | "partial"
  | "disconnected"
  | "paused"
  | "public"
  | "not-available";

const STYLES: Record<StatusKind, { dot: string; text: string }> = {
  connected: { dot: "bg-success", text: "text-success" },
  syncing: { dot: "bg-info animate-pulse", text: "text-info" },
  queued: { dot: "bg-subtle-foreground", text: "text-muted-foreground" },
  attention: { dot: "bg-warning", text: "text-warning" },
  expired: { dot: "bg-warning", text: "text-warning" },
  error: { dot: "bg-danger", text: "text-danger" },
  partial: { dot: "bg-warning", text: "text-warning" },
  disconnected: { dot: "bg-subtle-foreground", text: "text-muted-foreground" },
  paused: { dot: "bg-subtle-foreground", text: "text-muted-foreground" },
  public: { dot: "bg-info", text: "text-info" },
  "not-available": { dot: "bg-border-strong", text: "text-subtle-foreground" },
};

export function StatusPill({
  kind,
  label,
  title,
  className,
}: {
  kind: StatusKind;
  label: string;
  title?: string;
  className?: string;
}) {
  const style = STYLES[kind];
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-medium",
        style.text,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", style.dot)} aria-hidden="true" />
      {label}
    </span>
  );
}
