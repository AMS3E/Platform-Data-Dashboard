import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { controlClasses } from "./input";
import { Label } from "./label";

/**
 * Native <select> with the shared control style (custom). Kept native on purpose: it gives the platform's own
 * keyboard, screen-reader and mobile pickers.
 */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select data-slot="native-select" className={cn(controlClasses, "h-9 pr-8", className)} {...props}>
      {children}
    </select>
  );
}

interface FieldProps {
  label: string;
  error?: string | null;
  hint?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
  className?: string;
}

/** Label + control + hint/error, wired with aria-describedby and aria-invalid (custom, on the shadcn/ui Label). */
export function Field({ label, error, hint, children, className }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy })}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
