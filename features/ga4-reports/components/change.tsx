import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { formatPercentChange } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Change versus the comparison period. Direction is shown by an arrow and a sign; the colour stays neutral because
 * up is not good for every metric (bounce rate).
 */
export function Ga4Change({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return null;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : ArrowRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs tabular-nums text-muted-foreground", className)}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {formatPercentChange(value)}
      <span className="sr-only"> versus the comparison period</span>
    </span>
  );
}
