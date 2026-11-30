import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import type { Comparison } from "@/lib/api-types";
import { formatPercentChange, formatSignedChange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { changeView } from "../comparison";

/**
 * Change versus the comparison period, as returned by the backend. Direction is shown by an arrow and a sign, not
 * by colour alone. Missing changes explain why (policy, no previous data).
 */
export function ChangeIndicator({ comparison, className }: { comparison: Comparison | undefined; className?: string }) {
  const view = changeView(comparison);
  if (view.kind === "none") return null;
  if (view.kind === "policy") {
    return (
      <span tabIndex={0} title={view.reason} className={cn("cursor-help text-xs text-subtle-foreground", className)}>
        Change hidden<span className="sr-only">: {view.reason}</span>
      </span>
    );
  }
  if (view.kind === "unavailable") {
    return (
      <span tabIndex={0} title={view.reason} className={cn("cursor-help text-xs text-subtle-foreground", className)}>
        No change<span className="sr-only">: {view.reason}</span>
      </span>
    );
  }
  const Icon = view.direction === "up" ? ArrowUpRight : view.direction === "down" ? ArrowDownRight : ArrowRight;
  const label =
    view.percent !== null ? formatPercentChange(view.percent) : formatSignedChange(view.absolute, comparison!.unit);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-xs font-medium tabular-nums",
        view.good === true && "bg-success-soft text-success",
        view.good === false && "bg-danger-soft text-danger",
        view.good === null && "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
      <span className="sr-only"> versus the comparison period</span>
    </span>
  );
}
