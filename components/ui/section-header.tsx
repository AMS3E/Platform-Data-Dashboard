import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Heading for a dashboard section: title, optional one-line description, actions on the right. */
export function SectionHeader({
  title,
  description,
  actions,
  id,
  as: Heading = "h2",
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  id?: string;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0 space-y-0.5">
        <Heading id={id} className="text-sm font-semibold text-foreground">
          {title}
        </Heading>
        {description ? <p className="text-[13px] text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
