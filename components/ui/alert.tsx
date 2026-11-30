import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Alert (new-york) parts with this dashboard's tinted status colours. Customised:
 *  - each variant shows its icon unless `icon={false}` (or another icon) is passed;
 *  - only `destructive` is announced immediately (role="alert"); the others are polite (role="status");
 *  - `AlertAction` places a button at the end of the alert.
 */
const alertVariants = cva(
  "grid w-full grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-1 rounded-lg border px-3.5 py-3 text-[13px] " +
    "[&>svg]:col-start-1 [&>svg]:row-start-1 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        info: "border-info/30 bg-info-soft [&>svg]:text-info",
        success: "border-success/30 bg-success-soft [&>svg]:text-success",
        warning: "border-warning/30 bg-warning-soft [&>svg]:text-warning",
        destructive: "border-danger/30 bg-danger-soft [&>svg]:text-danger",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>["variant"]>;

const ICONS: Record<AlertVariant, LucideIcon> = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  destructive: AlertCircle,
};

function Alert({
  className,
  variant = "info",
  icon,
  children,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants> & { icon?: LucideIcon | false }) {
  const resolved = variant ?? "info";
  const Icon = icon === false ? null : (icon ?? ICONS[resolved]);
  return (
    <div
      data-slot="alert"
      data-variant={resolved}
      role={resolved === "destructive" ? "alert" : "status"}
      className={cn(alertVariants({ variant: resolved }), className)}
      {...props}
    >
      {Icon ? <Icon aria-hidden="true" /> : null}
      {children}
    </div>
  );
}

function AlertTitle({ className, ...props }: ComponentProps<"p">) {
  return <p data-slot="alert-title" className={cn("col-start-2 font-semibold text-foreground", className)} {...props} />;
}

function AlertDescription({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="alert-description" className={cn("col-start-2 text-foreground/90", className)} {...props} />
  );
}

function AlertAction({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("col-start-3 row-start-1", className)}
      {...props}
    />
  );
}

export { Alert, AlertAction, AlertDescription, AlertTitle, alertVariants, type AlertVariant };
