"use client";

import { Check, Copy } from "lucide-react";
import { useId, useState, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A titled card of the account details, with an optional action at the end of its title row. */
export function DetailCard({
  title,
  action,
  children,
  className,
  headingRef,
  focusId,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  /** The heading can take focus, so the drawer can open at this card (data-section). */
  focusId?: string;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col rounded-lg border border-border bg-card", className)}>
      <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h3
          id={id}
          ref={headingRef}
          tabIndex={focusId ? -1 : undefined}
          data-section={focusId}
          className="text-[13px] font-semibold outline-none focus-visible:underline"
        >
          {title}
        </h3>
        {action}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">{children}</div>
    </section>
  );
}

/** A label and value in a small tile of the overview. */
export function Fact({
  label,
  children,
  action,
  hint,
  className,
}: {
  label: string;
  children: ReactNode;
  action?: ReactNode;
  /** Shown on hover and to screen readers after the value. */
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 rounded-md border border-border bg-surface px-3 py-2", className)} title={hint}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1 text-[13px] font-medium">
        <span className="min-w-0 truncate">{children}</span>
        {action}
        {hint ? <span className="sr-only">. {hint}</span> : null}
      </dd>
    </div>
  );
}

/** Copies a value; says "Copied" to screen readers. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        className="size-6 shrink-0"
        aria-label={`Copy ${label}`}
        title={`Copy ${label}`}
        onClick={() => {
          navigator.clipboard
            ?.writeText(value)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
            .catch(() => undefined);
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      </Button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}
